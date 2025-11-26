import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose"
import { type HydratedDocument, Types } from "mongoose"

export type BloodRequestDocument = HydratedDocument<BloodRequest>

@Schema({ timestamps: true })
export class BloodRequest {
  @Prop({ type: Types.ObjectId, ref: "User", required: true })
  requesterId: Types.ObjectId

  @Prop({ required: true, enum: ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] })
  bloodType: string

  @Prop({ required: true })
  unitsNeeded: number

  @Prop()
  reason: string

  @Prop({
    type: Object,
    required: true,
  })
  facility: {
    name: string
    address: string
    phoneNumber: string
    latitude: number
    longitude: number
  }

  @Prop({ type: Object })
  urgency: {
    level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
    isEmergency: boolean
  }

  @Prop([
    {
      donorId: Types.ObjectId,
      status: String,
      acceptedAt: Date,
      completedAt: Date,
    },
  ])
  donations: Array<{
    donorId: Types.ObjectId
    status: "ACCEPTED" | "ON_WAY" | "ARRIVED" | "COMPLETED" | "REJECTED"
    acceptedAt: Date
    completedAt: Date
  }>

  @Prop({ default: "ACTIVE" })
  requestStatus: string

  @Prop()
  expiresAt: Date
}

export const BloodRequestSchema = SchemaFactory.createForClass(BloodRequest)
