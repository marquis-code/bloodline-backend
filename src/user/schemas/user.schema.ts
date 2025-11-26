import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose"
import type { HydratedDocument } from "mongoose"

export type UserDocument = HydratedDocument<User>

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true })
  email: string

  @Prop({ required: true })
  password: string

  @Prop({ required: true })
  firstName: string

  @Prop({ required: true })
  lastName: string

  @Prop()
  phoneNumber: string

  @Prop()
  profileImage: string

  @Prop({
    enum: ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"],
  })
  bloodType: string

  @Prop({ type: Object })
  location: {
    latitude: number
    longitude: number
    address: string
  }

  @Prop({ default: true })
  isAvailable: boolean

  @Prop()
  nextEligibilityDate: Date

  @Prop({ type: Object })
  emergencyContact: {
    name: string
    phoneNumber: string
    relationship: string
  }

  @Prop({ default: 0 })
  totalDonations: number

  @Prop({ default: 0 })
  totalRecruits: number

  @Prop([String])
  badges: string[]

  @Prop({ type: Object })
  notificationPreferences: {
    emergencyAlerts: boolean
    donationReminders: boolean
    communityUpdates: boolean
  }

  @Prop({ default: "INCOMPLETE" })
  profileStatus: string
}

export const UserSchema = SchemaFactory.createForClass(User)
