import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';

export interface InviteTokenPayload {
  type: 'invite';
  sessionId: string;
  roomName: string;
  role: 'customer';
}

export interface SessionTokenPayload {
  type: 'session';
  sessionId: string;
  roomName: string;
  role: 'agent';
  userId: string;
}

export type TokenPayload = InviteTokenPayload | SessionTokenPayload;

export const generateInviteToken = (sessionId: string, roomName: string): string => {
  const payload: InviteTokenPayload = {
    type: 'invite',
    sessionId,
    roomName,
    role: 'customer',
  };
  
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.inviteTokenExpiry as any,
  });
};

export const generateSessionToken = (sessionId: string, roomName: string, userId: string): string => {
  const payload: SessionTokenPayload = {
    type: 'session',
    sessionId,
    roomName,
    role: 'agent',
    userId,
  };
  
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.sessionTokenExpiry as any,
  });
};

export const verifyToken = (token: string): TokenPayload => {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as TokenPayload;
    return decoded;
  } catch (error) {
    throw new Error('Invalid or expired token');
  }
};
