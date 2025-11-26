import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from "@nestjs/websockets"
import type { Server, Socket } from "socket.io"
import { Injectable } from "@nestjs/common"
import { Subject } from "rxjs"

@WebSocketGateway({ cors: true })
@Injectable()
export class NotificationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server

  private donationProgressSubject = new Subject()
  private bloodRequestSubject = new Subject()
  private broadcastSubject = new Subject()

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`)
  }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`)
  }

  @SubscribeMessage("subscribe-donation-progress")
  subscribeDonationProgress(client: Socket, requestId: string) {
    client.join(`donation-${requestId}`)
  }

  @SubscribeMessage("subscribe-blood-requests")
  subscribeBloodRequests(client: Socket, userId: string) {
    client.join(`user-${userId}`)
  }

  broadcastDonationAccepted(data: any) {
    this.server.emit("donation-accepted", data)
    this.donationProgressSubject.next(data)
  }

  broadcastProgressUpdate(data: any) {
    this.server.to(`donation-${data.requestId}`).emit("progress-update", data)
    this.donationProgressSubject.next(data)
  }

  broadcastBloodRequest(data: any) {
    this.server.emit("blood-request", data)
    this.bloodRequestSubject.next(data)
  }

  broadcastMessage(data: any) {
    this.server.emit("broadcast", data)
    this.broadcastSubject.next(data)
  }

  getDonationProgressStream() {
    return this.donationProgressSubject.asObservable()
  }

  getBloodRequestStream() {
    return this.bloodRequestSubject.asObservable()
  }

  getBroadcastStream() {
    return this.broadcastSubject.asObservable()
  }
}
