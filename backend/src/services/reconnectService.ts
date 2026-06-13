import { sessionService } from './sessionService';
import { config } from '../config/env';

/**
 * Reconnect Service
 * Manages grace period for reconnecting participants
 */
class ReconnectService {
  private timers: Map<string, NodeJS.Timeout> = new Map();

  /**
   * Start grace period timer for a participant
   */
  startGracePeriod(participantId: string, onExpire: () => void) {
    // Cancel existing timer if any
    this.cancelGracePeriod(participantId);

    // Mark participant as pending reconnect
    sessionService.markParticipantPendingReconnect(participantId);

    // Start new timer
    const timer = setTimeout(() => {
      this.timers.delete(participantId);
      onExpire();
    }, config.reconnectGracePeriod);

    this.timers.set(participantId, timer);
  }

  /**
   * Cancel grace period (participant reconnected)
   */
  cancelGracePeriod(participantId: string) {
    const timer = this.timers.get(participantId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(participantId);
    }
  }

  /**
   * Check if participant is in grace period
   */
  isInGracePeriod(participantId: string): boolean {
    return this.timers.has(participantId);
  }

  /**
   * Clear all timers (cleanup)
   */
  clearAll() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }
}

export const reconnectService = new ReconnectService();
