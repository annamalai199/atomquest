import express from 'express';
import { sessionService } from '../services/sessionService';
import { livekitService } from '../services/livekitService';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAgent } from '../middleware/auth';
import { io } from '../index';
import { broadcastSessionUpdate } from '../sockets/adminSocket';

const router = express.Router();

/**
 * GET /api/admin/sessions
 * Get all sessions with live data
 */
router.get(
  '/sessions',
  requireAgent,
  asyncHandler(async (req, res) => {
    const sessions = await sessionService.getAllSessions(true);
    
    // Enhance with live participant data
    const liveSessions = await Promise.all(
      sessions.map(async (session) => {
        if (session.status === 'active') {
          const liveParticipants = await livekitService.listParticipants(session.roomName);
          return {
            ...session,
            liveParticipantCount: liveParticipants.length,
          };
        }
        return session;
      })
    );

    res.json({ sessions: liveSessions });
  })
);

/**
 * POST /api/admin/sessions/:id/end
 * Force end a session (admin override)
 */
router.post(
  '/sessions/:id/end',
  requireAgent,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const session = await sessionService.endSession(id);

    // Broadcast real-time update to admin dashboard
    try {
      broadcastSessionUpdate(io);
    } catch (broadcastErr) {
      console.error('Failed to broadcast session update:', broadcastErr);
    }

    res.json({
      success: true,
      session: {
        id: session.id,
        status: session.status,
        endedAt: session.endedAt,
      },
    });
  })
);

/**
 * GET /api/admin/stats
 * Get system statistics
 */
router.get(
  '/stats',
  requireAgent,
  asyncHandler(async (req, res) => {
    const activeSessions = await sessionService.getAllSessions(false);
    const rooms = await livekitService.listRooms();

    let totalParticipants = 0;
    for (const session of activeSessions) {
      totalParticipants += sessionService.getActiveParticipantCount(session.id);
    }

    res.json({
      activeSessions: activeSessions.length,
      totalParticipants,
      liveKitRooms: rooms.length,
    });
  })
);

export default router;
