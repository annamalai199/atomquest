import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';

const router = Router();

/**
 * DEMO USER STORE
 * ⚠️ SECURITY NOTE: For hackathon demo purposes only!
 * 
 * In production, this would:
 * - Store users in a proper database with a User model
 * - Hash passwords using bcrypt or argon2 (never store plain text)
 * - Implement proper password policies and account management
 * - Add rate limiting to prevent brute force attacks
 * - Use OAuth/SSO for enterprise deployments
 * 
 * Current implementation is intentionally simplified for demo clarity.
 */
const USERS = [
  { 
    email: 'admin@support.com', 
    password: 'admin123',  // ⚠️ DEMO ONLY - Never store plain text passwords in production!
    role: 'agent', 
    identity: 'malai', 
    name: 'Malai' 
  },
  { 
    email: 'customer@support.com', 
    password: 'customer123',  // ⚠️ DEMO ONLY - Would use bcrypt.hash() in production
    role: 'customer', 
    identity: 'john', 
    name: 'John' 
  }
];

interface AuthTokenPayload {
  role: string;
  identity: string;
  name: string;
  email: string;
}

// POST /api/auth/login
router.post('/login', (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ 
      error: 'Email and password are required' 
    });
  }

  const user = USERS.find(u => u.email === email && u.password === password);
  
  if (!user) {
    return res.status(401).json({ 
      error: 'Invalid email or password' 
    });
  }

  const token = jwt.sign(
    { 
      role: user.role, 
      identity: user.identity, 
      name: user.name, 
      email: user.email 
    } as AuthTokenPayload,
    config.jwtSecret,
    { expiresIn: '8h' }
  );

  res.json({ 
    token, 
    role: user.role, 
    identity: user.identity, 
    name: user.name 
  });
});

export default router;
