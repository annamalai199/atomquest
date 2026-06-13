import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { config } from '../config/env';

/**
 * LiveKit Service
 * This manages our self-hosted LiveKit server (Apache 2.0 open-source)
 * running in our own Docker infrastructure - NOT a third-party hosted API
 */
class LiveKitService {
  private roomService: RoomServiceClient;

  constructor() {
    // Initialize LiveKit room service client to communicate with our self-hosted server
    this.roomService = new RoomServiceClient(
      config.livekitUrl,
      config.livekitApiKey,
      config.livekitApiSecret
    );
  }

  /**
   * Generate LiveKit access token for a participant
   * GENERAL RULE: Customer tokens must only have roomJoin grant
   */
  async generateAccessToken(
    roomName: string,
    participantIdentity: string,
    participantName: string,
    metadata?: string
  ): Promise<string> {
    const at = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
      identity: participantIdentity,
      name: participantName,
      metadata,
    });

    // Parse metadata to determine role
    let role = 'customer';
    try {
      const meta = metadata ? JSON.parse(metadata) : {};
      role = meta.role || 'customer';
    } catch (err) {
      // Default to customer if parse fails
    }

    // Customer gets minimal permissions - only roomJoin
    if (role === 'customer') {
      at.addGrant({
        room: roomName,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        // NO roomAdmin, roomCreate, or roomRecord
      });
    } else {
      // Agent gets full permissions
      at.addGrant({
        room: roomName,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      });
    }

    return await at.toJwt();
  }

  /**
   * List participants in a room
   */
  async listParticipants(roomName: string) {
    try {
      const participants = await this.roomService.listParticipants(roomName);
      return participants;
    } catch (error) {
      console.error('Error listing participants:', error);
      return [];
    }
  }

  /**
   * Remove a participant from a room
   */
  async removeParticipant(roomName: string, participantIdentity: string) {
    try {
      await this.roomService.removeParticipant(roomName, participantIdentity);
    } catch (error) {
      console.error('Error removing participant:', error);
      throw error;
    }
  }

  /**
   * Delete a room (used when session ends)
   */
  async deleteRoom(roomName: string) {
    try {
      await this.roomService.deleteRoom(roomName);
    } catch (error) {
      console.error('Error deleting room:', error);
      // Don't throw - room might already be deleted
    }
  }

  /**
   * List all active rooms
   */
  async listRooms() {
    try {
      const rooms = await this.roomService.listRooms();
      return rooms;
    } catch (error) {
      console.error('Error listing rooms:', error);
      return [];
    }
  }
}

export const livekitService = new LiveKitService();
