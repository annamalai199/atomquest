import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import { config } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { setupAdminSocket } from './sockets/adminSocket';

// Import routes
import authRouter from './routes/auth';
import sessionsRouter from './routes/sessions';
import tokensRouter from './routes/tokens';
import chatRouter from './routes/chat';
import recordingRouter from './routes/recording';
import adminRouter from './routes/admin';
import metricsRouter from './routes/metrics';
import webhookRouter from './routes/webhook';

// Import services for cleanup job
import { sessionService } from './services/sessionService';
import { livekitService } from './services/livekitService';

// Load environment variables
dotenv.config();

// Create Express app
const app = express();
const httpServer = http.createServer(app);

// Setup Socket.IO for admin dashboard
export const io = setupAdminSocket(httpServer);

// Middleware - Allow localhost and any ngrok URLs
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  config.frontendUrl,
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    
    // Allow if in whitelist
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    // Allow any ngrok.io or ngrok-free.app domain
    if (origin.includes('.ngrok-free.app') || origin.includes('.ngrok.io') || origin.includes('.ngrok.app')) {
      return callback(null, true);
    }
    
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
  });
});

// API routes
app.use('/api/auth', authRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/tokens', tokensRouter);
app.use('/api/chat', chatRouter);
app.use('/api/recording', recordingRouter);
app.use('/api/admin', adminRouter);
app.use('/metrics', metricsRouter);
app.use('/webhook', webhookRouter);

// Serve recording files
app.use('/recordings', express.static('recordings'));

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Route not found', 
    code: 'NOT_FOUND' 
  });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
httpServer.listen(config.port, () => {
  console.log('='.repeat(60));
  console.log('🚀 AtomQuest Session Console Backend');
  console.log('='.repeat(60));
  console.log(`📡 Server running on port ${config.port}`);
  console.log(`🌍 Environment: ${config.nodeEnv}`);
  console.log(`🎥 LiveKit URL: ${config.livekitUrl}`);
  console.log(`🔗 Frontend URL: ${config.frontendUrl}`);
  console.log('='.repeat(60));
  console.log('');
  console.log('⚡ Server ready to accept connections');
  console.log('');
  console.log('NOTE: This uses self-hosted LiveKit (Apache 2.0 open-source)');
  console.log('      running in our own Docker infrastructure.');
  console.log('      All media routes through our servers.');
  console.log('='.repeat(60));
});

// BUG 5: Egress polling fallback - check for completed recordings every 15 seconds
setInterval(async () => {
  try {
    const { egressService } = await import('./services/egressService');
    const { prisma } = await import('./db/prismaClient');
    
    const processingSessions = await prisma.session.findMany({
      where: { recordingStatus: 'processing' },
    });

    for (const session of processingSessions) {
      if (!session.egressId) continue;

      try {
        const egressInfo = await egressService.getEgressInfo(session.egressId);
        
        // EgressStatus: 0=pending, 1=starting, 2=active, 3=ending, 4=complete, 5=failed
        if (egressInfo.status === 3 || egressInfo.status === 4) {
          // Complete - extract filename from file URL
          const filename = egressInfo.fileResults?.[0]?.filename || 
                          egressInfo.file?.filepath?.split('/').pop() || 
                          null;
          
          if (filename) {
            console.log(`Egress polling: Session ${session.id} recording complete: ${filename}`);
            await prisma.session.update({
              where: { id: session.id },
              data: {
                recordingStatus: 'ready',
                recordingUrl: `/recordings/${filename}`,
              },
            });
            await prisma.sessionEvent.create({
              data: {
                sessionId: session.id,
                type: 'recording_ready',
                detail: 'Recording processed and ready',
              },
            });
          }
        } else if (egressInfo.status === 5) {
          // Failed
          console.error(`Egress polling: Session ${session.id} recording failed`);
          await prisma.session.update({
            where: { id: session.id },
            data: { recordingStatus: 'failed' },
          });
          await prisma.sessionEvent.create({
            data: {
              sessionId: session.id,
              type: 'recording_failed',
              detail: 'Recording processing failed',
            },
          });
        }
      } catch (err) {
        console.error(`Egress polling error for session ${session.id}:`, err);
      }
    }
  } catch (err) {
    console.error('Egress polling error:', err);
  }
}, 15000);

// BUG 7: Auto-end abandoned sessions - check every 60 seconds
setInterval(async () => {
  try {
    const activeSessions = await sessionService.getAllSessions(false); // active only
    const now = Date.now();
    
    for (const session of activeSessions) {
      // Check session age - must be > 1 minute old (reduced from 10 minutes for faster cleanup)
      const ageMs = now - new Date(session.createdAt).getTime();
      if (ageMs < 1 * 60 * 1000) continue; // Skip if < 1 minute
      
      // Check live participant count from LiveKit
      try {
        const liveParticipants = await livekitService.listParticipants(session.roomName);
        if (liveParticipants.length === 0) {
          console.log(`Auto-ending abandoned session ${session.id} (0 participants, age: ${Math.floor(ageMs / 60000)} min)`);
          await sessionService.endSession(session.id);
        }
      } catch (err) {
        // If room doesn't exist, end the session
        console.log(`Auto-ending stale session ${session.id} (room no longer exists)`);
        await sessionService.endSession(session.id);
      }
    }
  } catch (err) {
    console.error('Abandoned session cleanup error:', err);
  }
}, 60000);

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  httpServer.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  httpServer.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});
