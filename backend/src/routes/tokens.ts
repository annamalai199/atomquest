import express from 'express';
import { livekitService } from '../services/livekitService';
import { sessionService } from '../services/sessionService';
import { verifyToken } from '../utils/jwt';
import { asyncHandler } from '../middleware/errorHandler';

const router = express.Router();

/**
 * POST /api/tokens/customer
 * Generate LiveKit access token for customer (using invite token)
 */
router.post(
  '/customer',
  asyncHandler(async (req, res) => {
    const { inviteToken, participantName } = req.body;

    if (!inviteToken) {
      res.status(400).json({ error: 'Invite token required', code: 'NO_INVITE_TOKEN' });
      return;
    }

    try {
      // Verify invite token
      const decoded = verifyToken(inviteToken);

      if (decoded.type !== 'invite' || decoded.role !== 'customer') {
        res.status(403).json({ error: 'Invalid invite token', code: 'INVALID_INVITE' });
        return;
      }

      // Check session exists and is active
      const session = await sessionService.getSession(decoded.sessionId);

      if (!session) {
        res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
        return;
      }

      if (session.status !== 'active') {
        res.status(400).json({ 
          error: 'This session has ended', 
          code: 'SESSION_ENDED' 
        });
        return;
      }

      // CRITICAL BUG 1 FIX: Check if participant already in LiveKit room
      const participantId = `customer-${decoded.sessionId}-${participantName || 'Customer'}`;
      const existingParticipants = await livekitService.listParticipants(decoded.roomName);
      if (existingParticipants.some(p => p.identity === participantId)) {
        res.status(409).json({ 
          error: 'Already in room', 
          code: 'ALREADY_IN_ROOM' 
        });
        return;
      }

      // Add participant to session
      const participant = await sessionService.addParticipant(
        decoded.sessionId,
        'customer',
        participantName || 'Customer'
      );

      // Generate LiveKit access token with consistent identity
      const accessToken = await livekitService.generateAccessToken(
        decoded.roomName,
        participantId,
        participantName || 'Customer',
        JSON.stringify({ role: 'customer', participantId: participant.id })
      );

      res.json({
        accessToken,
        participantId: participant.id,
        sessionId: decoded.sessionId,
        roomName: decoded.roomName,
        session: {
          id: session.id,
          issueDesc: session.issueDesc,
        },
      });
    } catch (error: any) {
      res.status(403).json({ 
        error: error.message || 'Invalid or expired invite token', 
        code: 'INVALID_TOKEN' 
      });
    }
  })
);

/**
 * POST /api/tokens/agent
 * Generate LiveKit access token for agent (using session token)
 */
router.post(
  '/agent',
  asyncHandler(async (req, res) => {
    const { sessionToken, participantName } = req.body;

    if (!sessionToken) {
      res.status(400).json({ error: 'Session token required', code: 'NO_SESSION_TOKEN' });
      return;
    }

    try {
      // Verify session token
      const decoded = verifyToken(sessionToken);

      if (decoded.type !== 'session' || decoded.role !== 'agent') {
        res.status(403).json({ error: 'Invalid session token', code: 'INVALID_SESSION_TOKEN' });
        return;
      }

      // Check session exists and is active
      const session = await sessionService.getSession(decoded.sessionId);

      if (!session) {
        res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
        return;
      }

      if (session.status !== 'active') {
        res.status(400).json({ 
          error: 'This session has ended', 
          code: 'SESSION_ENDED' 
        });
        return;
      }

      // CRITICAL BUG 1 FIX: Check if participant already in LiveKit room
      const participantId = `agent-${decoded.sessionId}-${participantName || 'Agent'}`;
      const existingParticipants = await livekitService.listParticipants(decoded.roomName);
      if (existingParticipants.some(p => p.identity === participantId)) {
        res.status(409).json({ 
          error: 'Already in room', 
          code: 'ALREADY_IN_ROOM' 
        });
        return;
      }

      // Add participant to session
      const participant = await sessionService.addParticipant(
        decoded.sessionId,
        'agent',
        participantName || 'Agent'
      );

      // Generate LiveKit access token with consistent identity
      const accessToken = await livekitService.generateAccessToken(
        decoded.roomName,
        participantId,
        participantName || 'Agent',
        JSON.stringify({ role: 'agent', participantId: participant.id })
      );

      res.json({
        accessToken,
        participantId: participant.id,
        sessionId: decoded.sessionId,
        roomName: decoded.roomName,
      });
    } catch (error: any) {
      res.status(403).json({ 
        error: error.message || 'Invalid or expired session token', 
        code: 'INVALID_TOKEN' 
      });
    }
  })
);

export default router;
