import { Injectable } from "@nestjs/common"
import type { Model } from "mongoose"
import type { User } from "../user/schemas/user.schema"
import type { BloodRequest } from "../blood-request/schemas/blood-request.schema"
import {
  DonationProgressStatusEnum,
  type DonationProgressUpdate,
  type DonationRequest,
} from "./types/donation-request.type"
import type {
  DonorDashboard,
  DonorProfile,
  NotificationPreference,
  MedicalEligibility,
} from "./types/donor-profile.type"
import { type ResourcesPage, ResourceCategoryEnum, type Resource } from "./types/resource.type"
import type { DonationFeedback } from "./types/feedback.type"
import type { AcceptRequestInput } from "./dto/accept-request.dto"
import type { RejectRequestInput } from "./dto/reject-request.dto"
import type { SubmitFeedbackInput } from "./dto/submit-feedback.dto"
import type { UpdateProgressInput } from "./dto/update-progress.dto"
import type { UpdateProfileInput } from "./dto/update-profile.dto"
import type { UpdateAvailabilityInput } from "./dto/update-availability.dto"
import type { UpdateNotificationPreferencesInput } from "./dto/update-notification-preferences.dto"
import type { DonorHistory } from "./types/donation-history.type" // Import DonorHistory

@Injectable()
export class DonorService {
  private userModel: Model<User>
  private bloodRequestModel: Model<BloodRequest>
  private feedbackModel: Model<DonationFeedback>
  private notificationModel: Model<NotificationPreference>

  constructor(
    userModel: Model<User>,
    bloodRequestModel: Model<BloodRequest>,
    feedbackModel: Model<DonationFeedback>,
    notificationModel: Model<NotificationPreference>,
  ) {
    this.userModel = userModel
    this.bloodRequestModel = bloodRequestModel
    this.feedbackModel = feedbackModel
    this.notificationModel = notificationModel
  }

  // ============= DASHBOARD & PROFILE =============

  async getDonorDashboard(userId: string): Promise<DonorDashboard> {
    const user = await this.userModel.findById(userId)

    const profileCompletion = this.calculateProfileCompletion(user)
    const donorStatus = this.getDonorStatus(user)
    const impact = await this.calculateDonorImpact(userId)
    const achievements = await this.getUserAchievements(userId)
    const nearbyRequests = await this.getNearbyBloodRequests(userId, 50)
    const donationHistory = await this.getDonationHistory(userId, 5)
    const communityActivity = await this.getCommunityActivity()

    return {
      welcomeMessage: `Welcome back, ${user.fullName}! 👋`,
      profileCompletion,
      donorStatus,
      impact,
      achievements,
      nearbyBloodRequests: nearbyRequests,
      donationHistory,
      communityActivity,
    }
  }

  async getDonorProfile(userId: string): Promise<DonorProfile> {
    const user = await this.userModel.findById(userId)
    if (!user) throw new Error("User not found")

    return {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      bloodType: user.bloodType,
      genotype: user.genotype,
      gender: user.gender,
      latitude: user.latitude,
      longitude: user.longitude,
      availability: user.availability,
      emergencyContact: user.emergencyContact,
      emergencyContactPhone: user.emergencyContactPhone,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<DonorProfile> {
    const user = await this.userModel.findByIdAndUpdate(userId, input, { new: true })
    if (!user) throw new Error("User not found")

    return this.getDonorProfile(userId)
  }

  async updateAvailability(userId: string, input: UpdateAvailabilityInput): Promise<DonorProfile> {
    const user = await this.userModel.findByIdAndUpdate(userId, { availability: input.status }, { new: true })
    if (!user) throw new Error("User not found")

    return this.getDonorProfile(userId)
  }

  // ============= NOTIFICATIONS & PREFERENCES =============

  async getNotificationPreferences(userId: string): Promise<NotificationPreference> {
    let prefs = await this.notificationModel.findOne({ userId })

    if (!prefs) {
      // Create default preferences
      prefs = await this.notificationModel.create({
        userId,
        emergencyAlerts: true,
        donationReminders: true,
        communityUpdates: false,
        reminderFrequency: "daily",
      })
    }

    return prefs
  }

  async updateNotificationPreferences(
    userId: string,
    input: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreference> {
    const prefs = await this.notificationModel.findOneAndUpdate({ userId }, input, { new: true })
    return prefs
  }

  // ============= BLOOD REQUESTS & DONATIONS =============

  async getNearbyBloodRequests(userId: string, radiusKm: number): Promise<DonationRequest[]> {
    const user = await this.userModel.findById(userId)
    if (!user) throw new Error("User not found")

    const requests = await this.bloodRequestModel
      .find({
        status: "ACTIVE",
        // $near geolocation query would go here with MongoDB geospatial index
      })
      .limit(10)

    return requests.map((req) => ({
      id: req._id.toString(),
      bloodType: req.bloodType,
      priority: req.priorityLevel,
      unitsNeeded: req.unitsNeeded,
      hospitalName: req.hospitalName,
      address: req.address,
      contactPhone: req.contactPhone,
      instructions: req.additionalNotes,
      createdAt: req.createdAt,
      status: DonationProgressStatusEnum.ACCEPTED,
      distance: this.calculateDistance(user.latitude, user.longitude, req.latitude, req.longitude),
    }))
  }

  async getBloodRequestDetails(requestId: string): Promise<DonationRequest> {
    const request = await this.bloodRequestModel.findById(requestId)
    if (!request) throw new Error("Request not found")

    return {
      id: request._id.toString(),
      bloodType: request.bloodType,
      priority: request.priorityLevel,
      unitsNeeded: request.unitsNeeded,
      hospitalName: request.hospitalName,
      address: request.address,
      contactPhone: request.contactPhone,
      instructions: request.additionalNotes,
      createdAt: request.createdAt,
      status: DonationProgressStatusEnum.ACCEPTED,
      distance: 0, // Distance would be calculated based on user location
    }
  }

  async acceptBloodRequest(userId: string, input: AcceptRequestInput): Promise<DonationProgressUpdate> {
    const request = await this.bloodRequestModel.findByIdAndUpdate(
      input.requestId,
      {
        acceptedBy: userId,
        status: "ACCEPTED",
        acceptedAt: new Date(),
      },
      { new: true },
    )

    return {
      requestId: request._id.toString(),
      status: DonationProgressStatusEnum.ACCEPTED,
      timestamp: new Date(),
      location: `${input.latitude},${input.longitude}`,
    }
  }

  async rejectBloodRequest(userId: string, input: RejectRequestInput): Promise<void> {
    await this.bloodRequestModel.findByIdAndUpdate(input.requestId, {
      status: "REJECTED",
      rejectedAt: new Date(),
      rejectionReason: input.reason,
    })
  }

  async updateDonationProgress(userId: string, input: UpdateProgressInput): Promise<DonationProgressUpdate> {
    const request = await this.bloodRequestModel.findByIdAndUpdate(
      input.requestId,
      {
        progressStatus: input.status,
        progressUpdatedAt: new Date(),
      },
      { new: true },
    )

    return {
      requestId: request._id.toString(),
      status: input.status,
      timestamp: new Date(),
      location: input.location,
      estimatedArrivalTime: input.estimatedArrivalTime,
    }
  }

  async getDonationHistory(userId: string, limit: number): Promise<DonorHistory[]> {
    const history = await this.bloodRequestModel.find({ acceptedBy: userId }).sort({ createdAt: -1 }).limit(limit)

    return history.map((req) => ({
      id: req._id.toString(),
      hospitalName: req.hospitalName,
      bloodType: req.bloodType,
      unitsGiven: req.unitsNeeded,
      donatedAt: req.createdAt,
      status: req.status,
      facilityName: req.facilityName,
      facilityAddress: req.address,
      facilityPhone: req.contactPhone,
    }))
  }

  // ============= RESOURCES =============

  async getResources(category: ResourceCategoryEnum, searchQuery?: string): Promise<ResourcesPage> {
    const allResources: Resource[] = [
      {
        id: "1",
        title: "Blood Donation 101",
        description: "A 7 series course on everything you need to know about the blood donation process",
        category: ResourceCategoryEnum.COURSES,
        imageUrl: "/images/blood-donation-101.png",
        duration: "5 Mins",
        actionText: "Take course",
        actionUrl: "/courses/blood-donation-101",
        isFeatured: true,
        createdAt: new Date(),
      },
      {
        id: "2",
        title: "Post-Donation Care",
        description: "Learn how to take care of yourself after donating blood",
        category: ResourceCategoryEnum.ARTICLES,
        imageUrl: "/images/post-donation-care.png",
        duration: "3 Mins",
        actionText: "Read article",
        actionUrl: "/articles/post-donation-care",
        isFeatured: false,
        createdAt: new Date(),
      },
    ]

    let filtered =
      category === ResourceCategoryEnum.ALL ? allResources : allResources.filter((r) => r.category === category)

    if (searchQuery) {
      filtered = filtered.filter(
        (r) =>
          r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          r.description.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    }

    return {
      resources: filtered,
      totalCount: filtered.length,
      categories: Object.values(ResourceCategoryEnum),
    }
  }

  // ============= FEEDBACK =============

  async submitFeedback(userId: string, input: SubmitFeedbackInput): Promise<DonationFeedback> {
    const feedback = await this.feedbackModel.create({
      userId,
      requestId: input.requestId,
      rating: input.rating,
      comments: input.comments,
      submittedAt: new Date(),
    })

    return {
      id: feedback._id.toString(),
      requestId: feedback.requestId,
      rating: feedback.rating,
      comments: feedback.comments,
      submittedAt: feedback.submittedAt,
    }
  }

  // ============= HELPER METHODS =============

  private calculateProfileCompletion(user: User): any {
    const fields = ["fullName", "email", "phone", "bloodType", "genotype", "location", "emergencyContact"]
    const completed = fields.filter((field) => user[field])
    const percent = Math.round((completed.length / fields.length) * 100)

    return {
      percentComplete: percent,
      completedFields: completed,
      remainingFields: fields.filter((f) => !user[f]),
    }
  }

  private getDonorStatus(user: User): any {
    return {
      availability: user.availability || "Available",
      bloodType: user.bloodType,
      nextEligibilityDate: this.calculateNextEligibilityDate(user),
      lastDonationDate: user.lastDonationDate,
    }
  }

  private calculateNextEligibilityDate(user: User): Date {
    const daysBetweenDonations = user.gender === "male" ? 56 : 112
    if (!user.lastDonationDate) return new Date() // Eligible now if never donated

    const nextDate = new Date(user.lastDonationDate)
    nextDate.setDate(nextDate.getDate() + daysBetweenDonations)
    return nextDate
  }

  async getMedicalEligibility(userId: string): Promise<MedicalEligibility> {
    const user = await this.userModel.findById(userId)
    const nextEligibleDate = this.calculateNextEligibilityDate(user)
    const today = new Date()
    const isEligible = today >= nextEligibleDate

    const daysSinceLastDonation = user.lastDonationDate
      ? Math.floor((today.getTime() - user.lastDonationDate.getTime()) / (1000 * 60 * 60 * 24))
      : 999
    const daysUntilEligible = Math.max(
      0,
      Math.floor((nextEligibleDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
    )

    return {
      isEligible,
      nextEligibleDate,
      reason: isEligible ? undefined : "Still in waiting period between donations",
      daysSinceLastDonation,
      daysUntilEligible,
    }
  }

  private async calculateDonorImpact(userId: string): Promise<any> {
    const donations = await this.bloodRequestModel.countDocuments({
      acceptedBy: userId,
      status: "FULFILLED",
    })

    return {
      totalDonations: donations,
      livesImpacted: donations * 3,
      emergenciesHandled: Math.floor(donations * 0.3),
      newDonorsRecruited: Math.floor(donations * 0.1),
    }
  }

  private async getUserAchievements(userId: string): Promise<any[]> {
    const donations = await this.bloodRequestModel.countDocuments({
      acceptedBy: userId,
      status: "FULFILLED",
    })

    const achievements = []

    if (donations >= 1) {
      achievements.push({
        id: "bronze",
        name: "Bronze Lifesaver",
        description: "5 donations completed",
        badge: "🥉",
        unlockedAt: new Date(),
        level: 1,
        streakDays: 0,
      })
    }

    if (donations >= 5) {
      achievements.push({
        id: "silver",
        name: "Silver Lifesaver",
        description: "10 donations completed",
        badge: "🥈",
        unlockedAt: new Date(),
        level: 2,
        streakDays: 0,
      })
    }

    return achievements
  }

  private async getCommunityActivity(): Promise<any[]> {
    return [
      {
        id: "1",
        message: "donated O+ blood at City General Hospital",
        actorName: "John A.",
        timestamp: new Date(),
        icon: "❤️",
      },
    ]
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371 // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180
    const dLon = ((lon2 - lon1) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return Math.round(R * c * 10) / 10
  }
}
