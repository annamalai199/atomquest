import express from 'express';
import { register, collectDefaultMetrics, Gauge, Counter } from 'prom-client';
import { sessionService } from '../services/sessionService';

const router = express.Router();

// Collect default metrics (CPU, memory, etc.)
collectDefaultMetrics({ register });

// Custom metrics
const activeSessionsGauge = new Gauge({
  name: 'active_sessions',
  help: 'Number of active sessions',
  registers: [register],
});

const connectedParticipantsGauge = new Gauge({
  name: 'connected_participants',
  help: 'Number of connected participants',
  registers: [register],
});

const errorCounter = new Counter({
  name: 'error_count',
  help: 'Total number of errors',
  labelNames: ['type'],
  registers: [register],
});

// Update metrics periodically
setInterval(async () => {
  try {
    const activeSessions = await sessionService.getAllSessions(false);
    activeSessionsGauge.set(activeSessions.length);

    let totalParticipants = 0;
    for (const session of activeSessions) {
      totalParticipants += sessionService.getActiveParticipantCount(session.id);
    }
    connectedParticipantsGauge.set(totalParticipants);
  } catch (error) {
    console.error('Error updating metrics:', error);
  }
}, 10000); // Update every 10 seconds

/**
 * GET /metrics
 * Prometheus metrics endpoint
 */
router.get('/', async (req, res) => {
  res.set('Content-Type', register.contentType);
  const metrics = await register.metrics();
  res.end(metrics);
});

// Export error counter for use in error handler
export { errorCounter };

export default router;
