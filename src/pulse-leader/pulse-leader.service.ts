import { Injectable, NotFoundException } from "@nestjs/common"
import type { Model } from "mongoose"
import type { BloodRequestDocument } from "../blood-request/schemas/blood-request.schema"
import type { UserDocument } from "../user/schemas/user.schema"
import type { SearchDonorsFilterDto } from "./dto/search-donors.dto"
import type { BroadcastMessageDto } from "./dto/broadcast-message.dto"
import type { NotificationGateway } from "../notification/notification.gateway"

@Injectable()
export class PulseLeaderService {
  constructor(
    private bloodRequestModel: Model<BloodRequestDocument>,
    private userModel: Model<UserDocument>,
    private notificationGateway: NotificationGateway,
  ) {}

  // Dashboard Statistics
  async getDashboardStatistics(pulseLeaderId: string) {
    const currentMonth = new Date()
    const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1)
    const monthEnd = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0)

    const [activeDonors, escalations, donations, emergencies, responseTime] = await Promise.all([
      this.userModel.countDocuments({
        availability: "Available",
        role: "DONOR",
        location: { $exists: true },
      }),

      this.bloodRequestModel.countDocuments({
        status: "Escalated",
        createdAt: { $gte: monthStart, $lte: monthEnd },
      }),

      this.bloodRequestModel.countDocuments({
        status: "Fulfilled",
        createdAt: { $gte: monthStart, $lte: monthEnd },
      }),

      this.bloodRequestModel.countDocuments({
        status: "Critical",
        createdAt: { $gte: monthStart, $lte: monthEnd },
      }),

      this.calculateAverageResponseTime(monthStart, monthEnd),
    ])

    const escalationRate = escalations > 0 ? (donations / escalations) * 100 : 0

    return {
      activeDonors,
      avgResponseTime: responseTime,
      escalationFulfillmentRate: escalationRate,
      totalRequests: escalations,
      totalDonations: donations,
      newDonorsRecruited: 8, // Placeholder - would be calculated
      emergenciesHandled: emergencies,
    }
  }

  private async calculateAverageResponseTime(startDate: Date, endDate: Date): Promise<string> {
    const requests = await this.bloodRequestModel
      .find({
        createdAt: { $gte: startDate, $lte: endDate },
        acceptedAt: { $exists: true },
      })
      .select("createdAt acceptedAt")

    if (requests.length === 0) return "0m 0s"

    const totalMs = requests.reduce((acc, req) => {
      const createdTime = new Date(req.createdAt).getTime()
      const acceptedTime = new Date(req.acceptedAt).getTime()
      return acc + (acceptedTime - createdTime)
    }, 0)

    const avgMs = Math.floor(totalMs / requests.length)
    const minutes = Math.floor(avgMs / 60000)
    const seconds = Math.floor((avgMs % 60000) / 1000)

    return `${minutes}m ${seconds}s`
  }

  // Monthly Coordination Metrics
  async getMonthlyMetrics(pulseLeaderId: string, month?: Date) {
    const targetMonth = month || new Date()
    const startDate = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1)
    const endDate = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0)

    const metrics = []
    const currentDate = new Date(startDate)

    while (currentDate <= endDate) {
      const dayStart = new Date(currentDate)
      const dayEnd = new Date(currentDate)
      dayEnd.setHours(23, 59, 59, 999)

      const [donations, requests] = await Promise.all([
        this.bloodRequestModel.countDocuments({
          status: "Fulfilled",
          createdAt: { $gte: dayStart, $lte: dayEnd },
        }),
        this.bloodRequestModel.countDocuments({
          createdAt: { $gte: dayStart, $lte: dayEnd },
        }),
      ])

      metrics.push({
        month: currentDate.toLocaleDateString("en-US", { month: "short" }),
        donations,
        requests,
      })

      currentDate.setDate(currentDate.getDate() + 1)
    }

    return metrics
  }

  // Search Donors with Filters
  async searchDonors(filters: SearchDonorsFilterDto, pulseLeaderId: string) {
    const query: any = { role: "DONOR" }

    if (filters.bloodType) {
      query.bloodType = filters.bloodType
    }

    if (filters.availability) {
      query.availability = filters.availability
    }

    if (filters.coordinates && filters.radiusKm) {
      query.location = {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: filters.coordinates,
          },
          $maxDistance: filters.radiusKm * 1000, // Convert to meters
        },
      }
    }

    const skip = filters.skip || 0
    const limit = filters.limit || 20

    const donors = await this.userModel
      .find(query)
      .select("_id fullName bloodType genotype location lastDonationDate availability phone email")
      .skip(skip)
      .limit(limit)
      .lean()

    return donors.map((donor) => ({
      id: donor._id,
      name: donor.fullName,
      bloodType: donor.bloodType,
      genotype: donor.genotype || "N/A",
      distanceKm: this.calculateDistance(filters.coordinates, donor.location?.coordinates),
      lastDonatedDate: donor.lastDonationDate || "Never",
      availability: donor.availability,
      phone: donor.phone,
      email: donor.email,
    }))
  }

  private calculateDistance(coords1: [number, number], coords2: [number, number]): number {
    if (!coords1 || !coords2) return 0

    const [lat1, lon1] = coords1
    const [lat2, lon2] = coords2

    const R = 6371 // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180
    const dLon = ((lon2 - lon1) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

    return R * c
  }

  // Broadcast Message
  async broadcastMessage(broadcastDto: BroadcastMessageDto, pulseLeaderId: string) {
    const request = await this.bloodRequestModel.findById(broadcastDto.requestId)
    if (!request) {
      throw new NotFoundException("Blood request not found")
    }

    // Find recipient donors based on filters
    let recipients = []

    if (broadcastDto.recipientDonorIds?.length > 0) {
      recipients = await this.userModel.find({
        _id: { $in: broadcastDto.recipientDonorIds },
        role: "DONOR",
      })
    } else {
      const query: any = { role: "DONOR" }

      if (broadcastDto.bloodType) {
        query.bloodType = broadcastDto.bloodType
      }

      if (broadcastDto.coordinates && broadcastDto.radiusKm) {
        query.location = {
          $near: {
            $geometry: {
              type: "Point",
              coordinates: broadcastDto.coordinates,
            },
            $maxDistance: broadcastDto.radiusKm * 1000,
          },
        }
      }

      recipients = await this.userModel.find(query).select("_id phone email")
    }

    // Send broadcast via WebSocket and optionally SMS/Push
    const broadcastMessage = {
      id: `msg_${Date.now()}`,
      requestId: broadcastDto.requestId,
      pulseLeaderId,
      messageContent: broadcastDto.messageContent,
      deliveryStatus: "sent",
      sentAt: new Date().toISOString(),
      recipientCount: recipients.length,
      deliveredCount: 0,
      readCount: 0,
    }

    // Emit via WebSocket for real-time delivery
    this.notificationGateway.broadcastDonationAlert(
      recipients.map((r) => r._id.toString()),
      {
        type: "BROADCAST_ALERT",
        requestId: broadcastDto.requestId,
        bloodType: request.bloodType,
        units: request.unitsNeeded,
        priority: request.priority,
        message: broadcastDto.messageContent,
      },
    )

    // TODO: Integrate SMS delivery via Twilio if broadcastMethod includes 'SMS'
    // TODO: Integrate Push notifications if broadcastMethod includes 'PUSH'

    return broadcastMessage
  }

  // Get Escalation History
  async getEscalationHistory(pulseLeaderId: string, limit = 5) {
    const escalations = await this.bloodRequestModel
      .find({ status: "Escalated" })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select("bloodType priority createdAt status acceptedCount")
      .lean()

    return escalations.map((esc) => ({
      id: esc._id,
      bloodType: esc.bloodType,
      urgency: esc.priority,
      posted: new Date(esc.createdAt).toISOString(),
      outcome: esc.status === "Fulfilled" ? "Fulfilled" : "Pending",
      donorsResponded: esc.acceptedCount || 0,
    }))
  }

  // Get Recent Activities
  async getRecentActivities(pulseLeaderId: string, limit = 10) {
    const activities = await this.bloodRequestModel
      .find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .select("bloodType unitsNeeded status createdAt requesterInfo")
      .lean()

    return activities.map((activity) => ({
      id: activity._id,
      activityType: "BLOOD_REQUEST",
      description:
        activity.status === "Fulfilled"
          ? `Coordinated ${activity.unitsNeeded} units of ${activity.bloodType}`
          : `Posted request for ${activity.unitsNeeded} units of ${activity.bloodType}`,
      actor: activity.requesterInfo?.name || "Unknown",
      timestamp: new Date(activity.createdAt).toISOString(),
      bloodType: activity.bloodType,
      units: activity.unitsNeeded,
    }))
  }

  // Get Request Fulfillment Breakdown
  async getRequestFulfillmentBreakdown(pulseLeaderId: string, filterBy: "bloodType" | "urgency" = "bloodType") {
    const requests = await this.bloodRequestModel.find({})

    const grouped = requests.reduce(
      (acc, req) => {
        const key = filterBy === "bloodType" ? req.bloodType : req.priority
        if (!acc[key]) {
          acc[key] = { total: 0, fulfilled: 0 }
        }
        acc[key].total++
        if (req.status === "Fulfilled") {
          acc[key].fulfilled++
        }
        return acc
      },
      {} as Record<string, { total: number; fulfilled: number }>,
    )

    return Object.entries(grouped).map(([label, data]) => ({
      label,
      value: data.total > 0 ? (data.fulfilled / data.total) * 100 : 0,
      status: data.fulfilled / data.total > 0.8 ? "Good" : data.fulfilled / data.total > 0.5 ? "Fair" : "Critical",
    }))
  }

  // Full Dashboard
  async getPulseLeaderDashboard(pulseLeaderId: string) {
    const [statistics, monthlyMetrics, recentRequests, activities, fulfillmentByBlood, fulfillmentByUrgency] =
      await Promise.all([
        this.getDashboardStatistics(pulseLeaderId),
        this.getMonthlyMetrics(pulseLeaderId),
        this.bloodRequestModel
          .find({ status: { $in: ["Escalated", "Active"] } })
          .limit(5)
          .sort({ createdAt: -1 }),
        this.getRecentActivities(pulseLeaderId),
        this.getRequestFulfillmentBreakdown(pulseLeaderId, "bloodType"),
        this.getRequestFulfillmentBreakdown(pulseLeaderId, "urgency"),
      ])

    return {
      statistics,
      monthlyMetrics,
      recentBloodRequests: recentRequests,
      recentActivities: activities,
      requestFulfillmentByBloodType: fulfillmentByBlood,
      requestFulfillmentByUrgency: fulfillmentByUrgency,
    }
  }
}
