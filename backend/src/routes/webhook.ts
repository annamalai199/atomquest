import express from 'express';
import { WebhookReceiver } from 'livekit-server-sdk';
import { config } from '../config/env';
import { prisma } from '../db/prismaClient';
import { egressService } from '../services/egressService';
import { reconnectService } from '../services/reconnectService';
import { sessionService } from '../services/sessionService';

const router = express.Router();

const webhookReceiver = new WebhookReceiver(
  config.livekitApiKey,
  config.livekitApiSecret
);

/**
 * POST /webhook/livekit
 * Handle LiveKit webhook events
 * BUG 5 FIX: Accept any content type for webhooks
 */
router.post('/livekit', express.raw({ type: '*/*' }), async (req, res) => {
  try {
    const body = req.body instanceof Buffer ? req.body.toString() : JSON.stringify(req.body);
    const authHeader = req.headers['authorization'] as string || '';
    const event = await webhookReceiver.receive(body, authHeader);

    console.log('LiveKit webhook event:', event.event);

    // BUG 10 FIX: Handle participant_left - start reconnect grace period
    if (event.event === 'participant_left' && event.participant && event.room) {
      const roomName = event.room.name;
      const identity = event.participant.identity;
      
      const session = await prisma.session.findFirst({ where: { roomName } });
      if (session) {
        const participant = await prisma.participant.findFirst({
          where: { 
            sessionId: session.id, 
            name: { contains: identity },
            status: 'active' 
          },
        });
        if (participant) {
          console.log(`Participant left: ${identity}, starting grace period`);
          reconnectService.startGracePeriod(participant.id, async () => {
            await sessionService.markParticipantLeft(participant.id);
          });
        }
      }
    }

    // BUG 10 FIX: Handle participant_joined - cancel reconnect grace period
    if (event.event === 'participant_joined' && event.participant && event.room) {
      const roomName = event.room.name;
      const identity = event.participant.identity;
      
      const session = await prisma.session.findFirst({ where: { roomName } });
      if (session) {
        const participant = await prisma.participant.findFirst({
          where: { sessionId: session.id, status: 'pending_reconnect' },
        });
        if (participant) {
          console.log(`Participant rejoined: ${identity}, canceling grace period`);
          reconnectService.cancelGracePeriod(participant.id);
          await sessionService.markParticipantReconnected(participant.id);
        }
      }
    }

    // BUG 5 FIX: Handle egress_ended event with correct filename extraction
    if (event.event === 'egress_ended' && event.egressInfo) {
      const egressId = event.egressInfo.egressId;
      
      // Find session by egressId OR processing status
      const session = await prisma.session.findFirst({
        where: { 
          OR: [
            { egressId },
            { recordingStatus: 'processing' }
          ]
        },
        orderBy: { createdAt: 'desc' },
      });

      if (session) {
        // fileResults[0].location = '/out/session-xxx-timestamp.mp4'
        // We serve from /recordings/* which maps to backend/recordings/
        const fileResults = event.egressInfo.fileResults;
        let recordingUrl: string | null = null;
        
        if (fileResults && fileResults.length > 0) {
          const fullPath = fileResults[0].location || fileResults[0].filename || '';
          // Extract just the filename from the path
          const filename = fullPath.split('/').pop() || `session-${session.id}.mp4`;
          recordingUrl = `/recordings/${filename}`;
        }

        await prisma.session.update({
          where: { id: session.id },
          data: {
            recordingStatus: 'ready',
            recordingUrl,
            egressId: null,
          },
        });

        await prisma.sessionEvent.create({
          data: {
            sessionId: session.id,
            type: 'recording_ready',
            detail: `Recording ready: ${recordingUrl}`,
          },
        });

        console.log(`✅ Recording ready for session ${session.id}: ${recordingUrl}`);
      }
    }

    // HIGH BUG 5 FIX: Handle room_finished event - auto-stop recording and end session
    if (event.event === 'room_finished' && event.room) {
      const roomName = event.room.name;
      
      // Find active session
      const session = await prisma.session.findFirst({
        where: {
          roomName,
          status: 'active',
        },
      });

      if (session) {
        console.log(`Room finished: ${roomName}, ending session ${session.id}`);
        
        // Stop recording if it exists
        if (session.egressId) {
          console.log(`Auto-stopping recording for finished room: ${roomName}`);
          try {
            await egressService.stopRecording(session.egressId);
            await prisma.session.update({
              where: { id: session.id },
              data: {
                recordingStatus: 'processing',
              },
            });
          } catch (err) {
            console.error('Error auto-stopping recording:', err);
          }
        }
        
        // End the session automatically
        try {
          await sessionService.endSession(session.id);
          console.log(`Session ${session.id} auto-ended after room finished`);
        } catch (err) {
          console.error('Error auto-ending session:', err);
        }
      }
    }

    res.sendStatus(200);
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.sendStatus(400);
  }
});

export default router;
