import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface Session {
  id: string;
  email: string;
  exp: number;
}

export interface AuthRequest extends Request {
  user?: Session;
}

export function verifySession(token: string): Session | null {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;

  try {
    const claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof claims !== 'string' && typeof claims.id === 'string' &&
        typeof claims.email === 'string' && typeof claims.exp === 'number') {
      return { id: claims.id, email: claims.email, exp: claims.exp };
    }
  } catch {
    return null;
  }
  return null;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : undefined;
  
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ error: 'Server configuration error' });
  }
  const session = verifySession(token);
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
  req.user = session;
  next();
}
