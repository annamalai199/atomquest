import { EgressClient, EncodedFileType, EncodedFileOutput, EncodingOptionsPreset, EgressStatus } from 'livekit-server-sdk';
import { config } from '../config/env';
import { prisma } from '../db/prismaClient';
import path from 'path';

/**
 * Egress Service
 * Manages recording via our self-hosted LiveKit Egress container
 */
class EgressService {
  private egressClient: EgressClient;

  constructor() {
    this.egressClient = new EgressClient(
      config.livekitUrl,
      config.livekitApiKey,
      config.livekitApiSecret
    );
  }

  /**
   * Start recording a room
   * CRITICAL BUG 4 FIX: Save egressId properly
   * FIX 7: Add explicit encoding options to ensure video track is included
   */
  async startRoomRecording(roomName: string, sessionId: string): Promise<string> {
    try {
      const filename = `session-${sessionId}-${Date.now()}.mp4`;
      
      // FIX: Use EncodedFileOutput class instance, not plain object
      const output = new EncodedFileOutput({
        fileType: EncodedFileType.MP4,
        filepath: `/out/${filename}`,
      });

      // FIX 7: Pass explicit layout and encoding options
      const egress = await this.egressClient.startRoomCompositeEgress(
        roomName,
        output,
        {
          layout: 'grid',
          encodingOptions: EncodingOptionsPreset.H264_720P_30,
        }
      );
      
      if (!egress.egressId) {
        throw new Error('Failed to start recording - no egressId returned');
      }

      console.log(`Recording started for room ${roomName}, egressId: ${egress.egressId}`);
      return egress.egressId;
    } catch (error: any) {
      console.error('Error starting recording:', error);
      throw new Error(`Failed to start recording: ${error.message}`);
    }
  }

  /**
   * Stop an active recording
   */
  async stopRecording(egressId: string): Promise<void> {
    try {
      await this.egressClient.stopEgress(egressId);
    } catch (error) {
      console.error('Error stopping recording:', error);
      throw new Error('Failed to stop recording');
    }
  }

  /**
   * Get recording status and info
   */
  async getEgressInfo(egressId: string) {
    try {
      const info = await this.egressClient.listEgress({ egressId });
      return info.length > 0 ? info[0] : null;
    } catch (error) {
      console.error('Error getting egress info:', error);
      return null;
    }
  }
}

/**
 * BUG 24 FIX: Poll for egress completion (shared function)
 * Used by both manual stop AND auto-stop-on-session-end
 */
export const pollEgressCompletion = async (egressId: string, sessionId: string, attempt = 0): Promise<void> => {
  if (attempt > 20) {
    // Give up after ~100s
    await prisma.session.update({
      where: { id: sessionId },
      data: { recordingStatus: 'failed' },
    });
    await prisma.sessionEvent.create({
      data: { sessionId, type: 'recording_failed', detail: 'Recording processing timed out' },
    });
    return;
  }

  const info = await egressService.getEgressInfo(egressId);

  if (info && info.status === EgressStatus.EGRESS_COMPLETE) {
    const fileResult = info.fileResults?.[0];
    const filename = fileResult?.filename || `session-${sessionId}.mp4`;
    await prisma.session.update({
      where: { id: sessionId },
      data: {
        recordingStatus: 'ready',
        recordingUrl: `/recordings/${path.basename(filename)}`,
      },
    });
    await prisma.sessionEvent.create({
      data: { sessionId, type: 'recording_ready', detail: 'Recording is ready to view' },
    });
    return;
  }

  if (info && info.status === EgressStatus.EGRESS_FAILED) {
    await prisma.session.update({
      where: { id: sessionId },
      data: { recordingStatus: 'failed' },
    });
    await prisma.sessionEvent.create({
      data: { sessionId, type: 'recording_failed', detail: `Recording failed: ${info.error || 'unknown error'}` },
    });
    return;
  }

  // Still processing — check again in 5s
  setTimeout(() => pollEgressCompletion(egressId, sessionId, attempt + 1), 5000);
};

export const egressService = new EgressService();
