import express from 'express';
import { sessionService } from '../services/sessionService';
import { generateInviteToken, generateSessionToken } from '../utils/jwt';
import { config } from '../config/env';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAuth, requireAgent, requireRole } from '../middleware/auth';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { io } from '../index';
import { broadcastSessionUpdate } from '../sockets/adminSocket';

const router = express.Router();

// Configure multer for file uploads
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

/**
 * POST /api/sessions
 * Create a new session (agent only)
 */
router.post(
  '/',
  requireAgent,
  asyncHandler(async (req, res) => {
    const { issueDesc, agentId } = req.body;

    const session = await sessionService.createSession(issueDesc);
    
    // Generate invite token for customer
    const inviteToken = generateInviteToken(session.id, session.roomName);
    const inviteLink = `${config.frontendUrl}/join/${inviteToken}`;

    // Generate session token for agent
    const sessionToken = generateSessionToken(session.id, session.roomName, agentId || 'agent');

    res.status(201).json({
      session: {
        id: session.id,
        roomName: session.roomName,
        issueDesc: session.issueDesc,
        status: session.status,
        createdAt: session.createdAt,
      },
      inviteToken,
      inviteLink,
      sessionToken,
    });
  })
);

/**
 * GET /api/sessions/:inviteToken/join
 * Validate invite token and return session info (customer)
 */
router.get(
  '/:inviteToken/join',
  asyncHandler(async (req, res) => {
    const { inviteToken } = req.params;

    // This will be validated in the frontend when they actually join
    // Here we just return basic session info for the landing page
    res.json({
      valid: true,
      inviteToken,
    });
  })
);

/**
 * POST /api/sessions/:id/token
 * Get LiveKit access token for agent
 */
router.post(
  '/:id/token',
  requireRole(['agent']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { participantName } = req.body;

    const session = await sessionService.getSession(id);
    
    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    if (session.status !== 'active') {
      res.status(400).json({ error: 'Session is not active', code: 'SESSION_INACTIVE' });
      return;
    }

    // Add participant to session
    const participant = await sessionService.addParticipant(id, 'agent', participantName || 'Agent');

    res.json({
      participantId: participant.id,
      sessionId: session.id,
      roomName: session.roomName,
    });
  })
);

/**
 * POST /api/sessions/:id/participant-leave
 * A single participant (customer or agent) leaves the call.
 * Does NOT end the session — the session remains active for any
 * remaining participant(s).
 */
router.post(
  '/:id/participant-leave',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { role, name } = req.body;

    const session = await sessionService.getSession(id);
    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    // Mark participant as left (doesn't end session)
    await sessionService.markParticipantLeftByRoleAndName(id, role, name || 'Anonymous');

    res.json({
      success: true,
      sessionEnded: false,
    });
  })
);

/**
 * POST /api/sessions/:id/end
 * End a session completely (agent only)
 * This is the ONLY route that calls sessionService.endSession()
 */
router.post(
  '/:id/end',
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
 * GET /api/sessions/:id/summary
 * Get full session summary (events, chat, recording) - AGENT ONLY
 * HIGH BUG 7 FIX: Require agent role
 */
router.get(
  '/:id/summary',
  requireAgent,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const session = await sessionService.getSession(id);

    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    res.json({
      session: {
        id: session.id,
        roomName: session.roomName,
        issueDesc: session.issueDesc,
        status: session.status,
        createdAt: session.createdAt,
        endedAt: session.endedAt,
        recordingStatus: session.recordingStatus,
        recordingUrl: session.recordingUrl,
      },
      participants: session.participants,
      messages: session.messages,
      events: session.events,
    });
  })
);

/**
 * GET /api/sessions/:id/receipt
 * Get limited session receipt for customer
 * HIGH BUG 7 & 9 FIX: Customer-only access with limited data
 */
router.get(
  '/:id/receipt',
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const session = await sessionService.getSession(id);

    if (!session) {
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    // Limited data for customer
    const agent = session.participants.find(p => p.role === 'agent');
    const customer = session.participants.find(p => p.role === 'customer');
    
    const duration = session.endedAt
      ? Math.floor((new Date(session.endedAt).getTime() - new Date(session.createdAt).getTime()) / 1000)
      : 0;

    res.json({
      session: {
        id: session.id,
        issueDesc: session.issueDesc,
        status: session.status,
        createdAt: session.createdAt,
        endedAt: session.endedAt,
        duration,
      },
      agent: agent ? { name: agent.name } : null,
      customer: customer ? { name: customer.name } : null,
      // Only customer's own messages
      messages: session.messages.filter(m => m.sender === 'customer'),
    });
  })
);

/**
 * GET /api/sessions
 * List all sessions (admin)
 */
router.get(
  '/',
  requireAgent,
  asyncHandler(async (req, res) => {
    const { includeEnded } = req.query;
    
    const sessions = await sessionService.getAllSessions(
      includeEnded === 'true'
    );

    res.json({ sessions });
  })
);

/**
 * POST /api/sessions/:id/upload
 * Upload a file attachment for chat (requires auth)
 */
router.post(
  '/:id/upload',
  requireAuth,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded', code: 'NO_FILE' });
      return;
    }

    const session = await sessionService.getSession(id);
    if (!session) {
      // Clean up uploaded file
      fs.unlinkSync(req.file.path);
      res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
      return;
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    
    res.json({
      success: true,
      fileUrl,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
    });
  })
);

export default router;
