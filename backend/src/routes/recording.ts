import express from 'express';
import { egressService, pollEgressCompletion } from '../services/egressService';
import { sessionService } from '../services/sessionService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAgent } from '../middleware/auth';
import { prisma } from '../db/prismaClient';

const router = express.Router();

/**
 * POST /api/sessions/:id/recording/start
 * Start recording (agent only)
 */
router.post(
  '/:id/start',
  requireAgent,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const session = await sessionService.getSession(id);

    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    if (session.status !== 'active') {
      res.status(400).json({ error: 'Session is not active', code: 'SESSION_INACTIVE' });
      return;
    }

    if (session.recordingStatus === 'recording') {
      res.status(400).json({ error: 'Recording already in progress', code: 'ALREADY_RECORDING' });
      return;
    }

    try {
      // Start recording via Egress
      const egressId = await egressService.startRoomRecording(session.roomName, session.id);
      
      // CRITICAL BUG 4 FIX: Save egressId to database
      await prisma.session.update({
        where: { id },
        data: {
          egressId,
          recordingStatus: 'recording',
        },
      });

      // Log event
      await prisma.sessionEvent.create({
        data: {
          sessionId: id,
          type: 'recording_started',
          detail: 'Recording started',
        },
      });

      res.json({
        success: true,
        egressId,
        recordingStatus: 'recording',
      });
    } catch (error: any) {
      console.error('Failed to start recording:', error);
      res.status(500).json({ 
        error: error.message || 'Failed to start recording', 
        code: 'RECORDING_START_FAILED' 
      });
    }
  })
);

/**
 * POST /api/sessions/:id/recording/stop
 * Stop recording (agent only)
 */
router.post(
  '/:id/stop',
  requireAgent,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const session = await sessionService.getSession(id);

    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    // CRITICAL BUG 4 FIX: Get egressId from database
    const egressId = session.egressId;

    if (!egressId) {
      res.status(400).json({ error: 'No active recording', code: 'NO_ACTIVE_RECORDING' });
      return;
    }

    try {
      // Stop recording
      await egressService.stopRecording(egressId);

      // CRITICAL BUG 4 FIX: Update status and clear egressId
      await prisma.session.update({
        where: { id },
        data: {
          recordingStatus: 'processing',
          egressId: null,
        },
      });

      // Log event
      await prisma.sessionEvent.create({
        data: {
          sessionId: id,
          type: 'recording_stopped',
          detail: 'Recording stopped — processing',
        },
      });

      // BUG 16 FIX: Start polling for egress completion in background
      pollEgressCompletion(egressId, id);

      res.json({
        success: true,
        recordingStatus: 'processing',
      });
    } catch (error: any) {
      console.error('Failed to stop recording:', error);
      res.status(500).json({ 
        error: error.message || 'Failed to stop recording', 
        code: 'RECORDING_STOP_FAILED' 
      });
    }
  })
);

/**
 * GET /api/sessions/:id/recording/status
 * Get recording status
 * SECURITY FIX: Requires authentication to prevent status polling abuse
 */
router.get(
  '/:id/status',
  requireAgent, // SECURITY FIX: Added authentication
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const session = await sessionService.getSession(id);

    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    res.json({
      recordingStatus: session.recordingStatus || 'none',
      recordingUrl: session.recordingUrl,
    });
  })
);

export default router;
