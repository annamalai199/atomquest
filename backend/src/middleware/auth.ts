import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';

export interface AuthUser {
  role: string;
  identity: string;
  name: string;
  email: string;
}

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// Middleware to require authentication
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const auth = req.headers.authorization;
  
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ 
      error: 'Access token required' 
    });
  }

  try {
    const token = auth.replace('Bearer ', '');
    req.user = jwt.verify(token, config.jwtSecret) as AuthUser;
    next();
  } catch {
    res.status(401).json({ 
      error: 'Invalid or expired token' 
    });
  }
};

// Middleware to require agent role
export const requireAgent = (req: Request, res: Response, next: NextFunction) => {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'agent') {
      return res.status(403).json({ 
        error: 'Agent access only' 
      });
    }
    next();
  });
};

// Middleware to check for specific roles
export const requireRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ 
          error: `Access restricted to: ${roles.join(', ')}` 
        });
      }
      next();
    });
  };
};
