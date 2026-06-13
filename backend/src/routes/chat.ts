import express from 'express';
import { prisma } from '../db/prismaClient';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';

const router = express.Router();

/**
 * POST /api/sessions/:id/chat
 * Persist a chat message
 * SECURITY: Requires authentication to prevent spam
 */
router.post(
  '/:id',
  requireAuth, // SECURITY FIX: Added authentication
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { sender, senderName, text } = req.body;

    if (!sender || !text) {
      res.status(400).json({ 
        error: 'Sender and text are required', 
        code: 'MISSING_FIELDS' 
      });
      return;
    }

    const message = await prisma.chatMessage.create({
      data: {
        sessionId: id,
        sender,
        senderName: senderName || 'Anonymous',
        text,
      },
    });

    res.status(201).json({ message });
  })
);

/**
 * GET /api/sessions/:id/chat
 * Get chat history for a session
 * SECURITY: Requires authentication to protect privacy
 */
router.get(
  '/:id',
  requireAuth, // SECURITY FIX: Added authentication
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const messages = await prisma.chatMessage.findMany({
      where: { sessionId: id },
      orderBy: { sentAt: 'asc' },
    });

    res.json({ messages });
  })
);

export default router;
