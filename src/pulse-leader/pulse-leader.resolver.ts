import { Resolver, Query, Mutation, Args } from "@nestjs/graphql"
import { UseGuards } from "@nestjs/common"
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard"
import type { PulseLeaderService } from "./pulse-leader.service"
import {
  PulseLeaderDashboardType,
  DonorSearchResultType,
  BroadcastMessageType,
  EscalationHistoryType,
  RecentActivityType,
} from "./types/pulse-leader.type"
import type { SearchDonorsFilterDto } from "./dto/search-donors.dto"
import type { BroadcastMessageDto } from "./dto/broadcast-message.dto"

@Resolver()
@UseGuards(JwtAuthGuard)
export class PulseLeaderResolver {
  constructor(private pulseLeaderService: PulseLeaderService) {}

  @Query(() => PulseLeaderDashboardType)
  async getPulseLeaderDashboard(user: any) {
    const userId = user.id // Extract user id manually
    return this.pulseLeaderService.getPulseLeaderDashboard(userId)
  }

  @Query(() => [DonorSearchResultType])
  async searchDonors(@Args('filters') filters: SearchDonorsFilterDto, user: any) {
    const userId = user.id // Extract user id manually
    return this.pulseLeaderService.searchDonors(filters, userId)
  }

  @Query(() => [EscalationHistoryType])
  async getEscalationHistory(@Args('limit', { type: () => Number, nullable: true }) limit: number, user: any) {
    const userId = user.id // Extract user id manually
    return this.pulseLeaderService.getEscalationHistory(userId, limit)
  }

  @Mutation(() => BroadcastMessageType)
  async broadcastMessage(@Args('input') broadcastDto: BroadcastMessageDto, user: any) {
    const userId = user.id // Extract user id manually
    return this.pulseLeaderService.broadcastMessage(broadcastDto, userId)
  }

  @Query(() => [RecentActivityType])
  async getRecentActivities(@Args('limit', { type: () => Number, nullable: true }) limit: number, user: any) {
    const userId = user.id // Extract user id manually
    return this.pulseLeaderService.getRecentActivities(userId, limit)
  }
}
