import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Database
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',
  
  // LiveKit (self-hosted)
  livekitUrl: process.env.LIVEKIT_URL || 'ws://localhost:7880',
  livekitApiKey: process.env.LIVEKIT_API_KEY || 'devkey',
  livekitApiSecret: process.env.LIVEKIT_API_SECRET || 'secret',
  
  // JWT
  jwtSecret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production',
  
  // CORS
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  
  // Invite token expiration (30 minutes)
  inviteTokenExpiry: '30m',
  
  // Session token expiration (2 hours)
  sessionTokenExpiry: '2h',
  
  // Reconnect grace period (30 seconds)
  reconnectGracePeriod: 30000,
};
