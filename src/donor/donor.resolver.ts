import { Resolver, Query, Mutation, Subscription, Args } from "@nestjs/graphql"
import type { DonorService } from "./donor.service"
import { DonorDashboard, DonorProfile, NotificationPreference, MedicalEligibility } from "./types/donor-profile.type"
import { DonationRequest, DonationProgressUpdate } from "./types/donation-request.type"
import { ResourcesPage, ResourceCategoryEnum } from "./types/resource.type"
import { DonationFeedback } from "./types/feedback.type"
import { DonationHistory } from "./types/donation-history.type"
import type { AcceptRequestInput } from "./dto/accept-request.dto"
import type { RejectRequestInput } from "./dto/reject-request.dto"
import type { SubmitFeedbackInput } from "./dto/submit-feedback.dto"
import type { UpdateProgressInput } from "./dto/update-progress.dto"
import type { UpdateProfileInput } from "./dto/update-profile.dto"
import type { UpdateAvailabilityInput } from "./dto/update-availability.dto"
import type { UpdateNotificationPreferencesInput } from "./dto/update-notification-preferences.dto"
import type { NotificationGateway } from "../notification/notification.gateway"
import type { User } from "../auth/entities/user.entity"

@Resolver()
export class DonorResolver {
  constructor(
    private readonly donorService: DonorService,
    private readonly notificationGateway: NotificationGateway,
  ) {}

  // ============= QUERIES =============

  @Query(() => DonorDashboard)
  async getDonorDashboard(user: User): Promise<DonorDashboard> {
    return this.donorService.getDonorDashboard(user.id)
  }

  @Query(() => DonorProfile)
  async getDonorProfile(user: User): Promise<DonorProfile> {
    return this.donorService.getDonorProfile(user.id)
  }

  @Query(() => [DonationRequest])
  async getNearbyBloodRequests(
    user: User,
    @Args("radiusKm", { type: () => Number, nullable: true }) radiusKm?: number,
  ): Promise<DonationRequest[]> {
    return this.donorService.getNearbyBloodRequests(user.id, radiusKm || 50)
  }

  @Query(() => DonationRequest)
  async getBloodRequestDetails(
    @Args("requestId") requestId: string,
  ): Promise<DonationRequest> {
    return this.donorService.getBloodRequestDetails(requestId)
  }

  @Query(() => ResourcesPage)
  async getResources(
    @Args("category", { type: () => ResourceCategoryEnum, nullable: true }) category?: ResourceCategoryEnum,
    @Args("searchQuery", { nullable: true }) searchQuery?: string,
  ): Promise<ResourcesPage> {
    return this.donorService.getResources(category || ResourceCategoryEnum.ALL, searchQuery)
  }

  @Query(() => [DonationHistory])
  async getDonationHistory(
    user: User,
    @Args("limit", { type: () => Number, nullable: true }) limit?: number,
  ): Promise<DonationHistory[]> {
    return this.donorService.getDonationHistory(user.id, limit || 10)
  }

  @Query(() => NotificationPreference)
  async getNotificationPreferences(user: User): Promise<NotificationPreference> {
    return this.donorService.getNotificationPreferences(user.id)
  }

  @Query(() => MedicalEligibility)
  async getMedicalEligibility(user: User): Promise<MedicalEligibility> {
    return this.donorService.getMedicalEligibility(user.id)
  }

  // ============= MUTATIONS =============

  @Mutation(() => DonorProfile)
  async updateProfile(user: User, @Args("input") input: UpdateProfileInput): Promise<DonorProfile> {
    return this.donorService.updateProfile(user.id, input)
  }

  @Mutation(() => DonorProfile)
  async updateAvailability(user: User, @Args("input") input: UpdateAvailabilityInput): Promise<DonorProfile> {
    return this.donorService.updateAvailability(user.id, input)
  }

  @Mutation(() => NotificationPreference)
  async updateNotificationPreferences(
    user: User,
    @Args("input") input: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreference> {
    return this.donorService.updateNotificationPreferences(user.id, input)
  }

  @Mutation(() => DonationProgressUpdate)
  async acceptBloodRequest(user: User, @Args("input") input: AcceptRequestInput): Promise<DonationProgressUpdate> {
    const result = await this.donorService.acceptBloodRequest(user.id, input)
    this.notificationGateway.broadcastDonationAccepted(result)
    return result
  }

  @Mutation(() => Boolean)
  async rejectBloodRequest(user: User, @Args("input") input: RejectRequestInput): Promise<boolean> {
    await this.donorService.rejectBloodRequest(user.id, input)
    return true
  }

  @Mutation(() => DonationProgressUpdate)
  async updateDonationProgress(user: User, @Args("input") input: UpdateProgressInput): Promise<DonationProgressUpdate> {
    const result = await this.donorService.updateDonationProgress(user.id, input)
    this.notificationGateway.broadcastProgressUpdate(result)
    return result
  }

  @Mutation(() => DonationFeedback)
  async submitDonationFeedback(user: User, @Args("input") input: SubmitFeedbackInput): Promise<DonationFeedback> {
    return this.donorService.submitFeedback(user.id, input)
  }

  // ============= SUBSCRIPTIONS =============

  @Subscription(() => DonationProgressUpdate)
  donationProgressUpdated(@Args("requestId") requestId: string) {
    return this.notificationGateway.getDonationProgressStream(requestId)
  }

  @Subscription(() => DonationRequest)
  nearbyBloodRequestAlert(user: User) {
    return this.notificationGateway.getBloodRequestStream(user.id)
  }
}
