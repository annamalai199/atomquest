import { Server as SocketIOServer } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { config } from '../config/env';
import { sessionService } from '../services/sessionService';

/**
 * Admin Socket.IO Handler
 * Provides real-time updates to admin dashboard
 */
export const setupAdminSocket = (httpServer: HTTPServer): SocketIOServer => {
  // Allow localhost and any ngrok domain
  const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:5174',
    config.frontendUrl,
  ];
  
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        if (origin.includes('.ngrok-free.app') || origin.includes('.ngrok.io') || origin.includes('.ngrok.app')) {
          return callback(null, true);
        }
        callback(new Error('Not allowed by CORS'));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    path: '/socket.io',
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    console.log('Admin client connected:', socket.id);

    // Send ALL sessions on initial connect (not just active)
    sessionService.getAllSessions(true).then((sessions) => {
      socket.emit('sessions:list', sessions);
    });

    socket.on('disconnect', () => {
      console.log('Admin client disconnected:', socket.id);
    });
  });

  return io;
};

/**
 * Broadcast session update to all connected admin clients
 */
export const broadcastSessionUpdate = (io: SocketIOServer) => {
  // Broadcast ALL sessions (active + ended) so admin can see full history
  sessionService.getAllSessions(true).then((sessions) => {
    io.emit('sessions:list', sessions);
  });
};
