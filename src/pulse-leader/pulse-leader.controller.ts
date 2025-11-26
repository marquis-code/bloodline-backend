import { Controller, Get, Post, Body, Query, UseGuards } from "@nestjs/common"
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard"
import type { PulseLeaderService } from "./pulse-leader.service"
import type { SearchDonorsFilterDto } from "./dto/search-donors.dto"
import type { BroadcastMessageDto } from "./dto/broadcast-message.dto"

@Controller("api/pulse-leader")
@UseGuards(JwtAuthGuard)
export class PulseLeaderController {
  constructor(private pulseLeaderService: PulseLeaderService) {}

  @Get("dashboard")
  async getDashboard(user: any) {
    return this.pulseLeaderService.getPulseLeaderDashboard(user.id)
  }

  @Get("statistics")
  async getStatistics(user: any) {
    return this.pulseLeaderService.getDashboardStatistics(user.id)
  }

  @Get("monthly-metrics")
  async getMonthlyMetrics(@Query('month') month?: string, user?: any) {
    return this.pulseLeaderService.getMonthlyMetrics(user?.id, month ? new Date(month) : undefined)
  }

  @Post("search-donors")
  async searchDonors(@Body() filters: SearchDonorsFilterDto, user: any) {
    return this.pulseLeaderService.searchDonors(filters, user.id)
  }

  @Get("escalation-history")
  async getEscalationHistory(@Query('limit') limit?: number, user?: any) {
    return this.pulseLeaderService.getEscalationHistory(user?.id, limit)
  }

  @Get("recent-activities")
  async getRecentActivities(@Query('limit') limit?: number, user?: any) {
    return this.pulseLeaderService.getRecentActivities(user?.id, limit)
  }

  @Post("broadcast")
  async broadcastMessage(@Body() broadcastDto: BroadcastMessageDto, user: any) {
    return this.pulseLeaderService.broadcastMessage(broadcastDto, user.id)
  }

  @Get("fulfillment-breakdown")
  async getFulfillmentBreakdown(@Query('filterBy') filterBy: 'bloodType' | 'urgency' = 'bloodType', user?: any) {
    return this.pulseLeaderService.getRequestFulfillmentBreakdown(user?.id, filterBy)
  }
}
