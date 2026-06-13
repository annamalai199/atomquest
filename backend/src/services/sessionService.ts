import { prisma } from '../db/prismaClient';
import { v4 as uuidv4 } from 'uuid';
import { livekitService } from './livekitService';

/**
 * Session Service
 * Core business logic for session management
 */
class SessionService {
  private activeParticipants: Map<string, Set<string>> = new Map();

  /**
   * Create a new session
   */
  async createSession(issueDesc?: string) {
    const roomName = `session-${uuidv4()}`;
    
    const session = await prisma.session.create({
      data: {
        roomName,
        issueDesc,
        status: 'active',
        recordingStatus: 'none',
      },
    });

    this.activeParticipants.set(session.id, new Set());

    return session;
  }

  /**
   * Add participant to session
   * BUG 19 FIX: Use findFirst with deduplication check to prevent race condition duplicates
   * Note: Full upsert with identity field requires database migration - using fallback approach
   */
  async addParticipant(sessionId: string, role: 'agent' | 'customer', name: string = 'Anonymous') {
    // Check for existing active participant to avoid duplicates
    const existing = await prisma.participant.findFirst({
      where: {
        sessionId,
        role,
        name,
        status: { in: ['active', 'pending_reconnect'] },
      },
      orderBy: { joinedAt: 'desc' },
    });

    if (existing) {
      // Reuse the existing participant record instead of creating a duplicate
      if (existing.status === 'pending_reconnect') {
        return this.markParticipantReconnected(existing.id);
      }
      return existing;
    }

    const participant = await prisma.participant.create({
      data: {
        sessionId,
        role,
        name,
        joinedAt: new Date(),
        status: 'active',
      },
    });

    // Only log a "joined" event if this was a NEW row
    // Check if an event already exists for this participant within the last 5 seconds to avoid duplicate events
    const recentEvent = await prisma.sessionEvent.findFirst({
      where: {
        sessionId,
        type: 'joined',
        detail: `${name} (${role}) joined the session`,
        occurredAt: { gte: new Date(Date.now() - 5000) },
      },
    });

    if (!recentEvent) {
      await prisma.sessionEvent.create({
        data: {
          sessionId,
          type: 'joined',
          detail: `${name} (${role}) joined the session`,
        },
      });
    }

    // Track in memory
    const participants = this.activeParticipants.get(sessionId) || new Set();
    participants.add(participant.id);
    this.activeParticipants.set(sessionId, participants);

    return participant;
  }

  /**
   * Mark participant as left by role and name
   * BUG 23 FIX: Used when a participant leaves without ending the session
   */
  async markParticipantLeftByRoleAndName(sessionId: string, role: string, name: string) {
    // Find the most recent active participant matching role/name
    const participant = await prisma.participant.findFirst({
      where: {
        sessionId,
        role,
        name,
        status: { not: 'left' },
      },
      orderBy: { joinedAt: 'desc' },
    });

    if (!participant) {
      console.warn(`No active participant found for ${role}/${name} in session ${sessionId}`);
      return;
    }

    await prisma.participant.update({
      where: { id: participant.id },
      data: {
        leftAt: new Date(),
        status: 'left',
      },
    });

    await prisma.sessionEvent.create({
      data: {
        sessionId,
        type: 'participant_left',
        detail: `${name} (${role}) left the session`,
      },
    });

    // Remove from active tracking
    const participants = this.activeParticipants.get(sessionId);
    if (participants) {
      participants.delete(participant.id);
    }

    return participant;
  }

  /**
   * Mark participant as left
   */
  async markParticipantLeft(participantId: string) {
    const participant = await prisma.participant.update({
      where: { id: participantId },
      data: {
        leftAt: new Date(),
        status: 'left',
      },
    });

    await prisma.sessionEvent.create({
      data: {
        sessionId: participant.sessionId,
        type: 'left',
        detail: `${participant.name} (${participant.role}) left the session`,
      },
    });

    // Remove from active tracking
    const participants = this.activeParticipants.get(participant.sessionId);
    if (participants) {
      participants.delete(participantId);
    }

    return participant;
  }

  /**
   * Mark participant as pending reconnect
   */
  async markParticipantPendingReconnect(participantId: string) {
    await prisma.participant.update({
      where: { id: participantId },
      data: {
        status: 'pending_reconnect',
      },
    });
  }

  /**
   * Mark participant as reconnected
   */
  async markParticipantReconnected(participantId: string) {
    const participant = await prisma.participant.update({
      where: { id: participantId },
      data: {
        status: 'active',
      },
    });

    await prisma.sessionEvent.create({
      data: {
        sessionId: participant.sessionId,
        type: 'reconnected',
        detail: `${participant.name} (${participant.role}) reconnected`,
      },
    });

    return participant;
  }

  /**
   * End a session
   */
  async endSession(sessionId: string) {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { participants: true },
    });

    if (!session) {
      throw new Error('Session not found');
    }

    if (session.status === 'ended') {
      return session;
    }

    // BUG 3 FIX: AUTO-STOP RECORDING if active — do this BEFORE deleting the room
    if (session.egressId && session.recordingStatus === 'recording') {
      console.log(`Auto-stopping recording for session ${sessionId}, egressId: ${session.egressId}`);
      try {
        const { egressService, pollEgressCompletion } = await import('./egressService');
        await egressService.stopRecording(session.egressId);
        await prisma.session.update({
          where: { id: sessionId },
          data: { recordingStatus: 'processing' },
        });
        await prisma.sessionEvent.create({
          data: {
            sessionId,
            type: 'recording_auto_stopped',
            detail: 'Recording auto-stopped when session ended',
          },
        });
        
        // BUG 24 FIX: Kick off background polling so status reaches 'ready'/'failed'
        pollEgressCompletion(session.egressId, sessionId);
      } catch (err) {
        console.error('Failed to auto-stop recording on session end:', err);
        // Continue ending the session even if stop fails
      }
    }

    // Update all active participants (best-effort)
    try {
      await prisma.participant.updateMany({
        where: {
          sessionId,
          status: { not: 'left' },
        },
        data: {
          leftAt: new Date(),
          status: 'left',
        },
      });
    } catch (err) {
      console.error('Error updating participants on end:', err);
    }

    // Update session status (critical operation)
    const updatedSession = await prisma.session.update({
      where: { id: sessionId },
      data: {
        status: 'ended',
        endedAt: new Date(),
      },
    });

    // Log session end event (best-effort)
    try {
      await prisma.sessionEvent.create({
        data: {
          sessionId,
          type: 'ended',
          detail: 'Session ended',
        },
      });
    } catch (err) {
      console.error('Error logging end event:', err);
    }

    // Remove all live participants from LiveKit room (best-effort)
    try {
      const liveParticipants = await livekitService.listParticipants(session.roomName);
      for (const p of liveParticipants) {
        try {
          await livekitService.removeParticipant(session.roomName, p.identity);
        } catch (err) {
          console.error(`Error removing participant ${p.identity}:`, err);
        }
      }
    } catch (err) {
      console.error('Error removing live participants:', err);
    }

    // Delete LiveKit room (best-effort)
    try {
      await livekitService.deleteRoom(session.roomName);
    } catch (err) {
      console.error('Error deleting LiveKit room:', err);
    }

    // Clean up tracking
    this.activeParticipants.delete(sessionId);

    return updatedSession;
  }

  /**
   * Get session by ID
   */
  async getSession(sessionId: string) {
    return prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        participants: true,
        messages: { orderBy: { sentAt: 'asc' } },
        events: { orderBy: { occurredAt: 'asc' } },
      },
    });
  }

  /**
   * Get all sessions (for admin)
   */
  async getAllSessions(includeEnded: boolean = true) {
    return prisma.session.findMany({
      where: includeEnded ? {} : { status: 'active' },
      include: {
        participants: true,
        _count: {
          select: { messages: true, events: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Update recording status
   */
  async updateRecordingStatus(sessionId: string, status: string, url?: string) {
    await prisma.session.update({
      where: { id: sessionId },
      data: {
        recordingStatus: status,
        ...(url && { recordingUrl: url }),
      },
    });
  }

  /**
   * Get active participant count
   */
  getActiveParticipantCount(sessionId: string): number {
    return this.activeParticipants.get(sessionId)?.size || 0;
  }
}

export const sessionService = new SessionService();
