import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';
import type { Db } from '../db/connection.js';

const scryptAsync = promisify(crypto.scrypt);

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'client' | 'jastiper';
  city: string;
  phone: string;
  bio: string;
  verified: boolean;
  rating: number;
  completedTrips: number;
  walletBalanceIdr: number;
  isGuest: boolean;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  authToken?: string;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as 'client' | 'jastiper',
    city: String(row.city || ''),
    phone: String(row.phone || ''),
    bio: String(row.bio || ''),
    verified: Boolean(row.verified),
    rating: Number(row.rating ?? 4.9),
    completedTrips: Number(row.completed_trips ?? 0),
    walletBalanceIdr: Number(row.wallet_balance_idr ?? 0),
    isGuest: Boolean(row.is_guest),
  };
}

export async function createSession(db: Db, userId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await db.query('INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)', [
    token,
    userId,
    expiresAt,
  ]);
  return token;
}

export function attachAuth(db: Db) {
  return async (req: AuthedRequest, _res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return next();
      }
      const res = await db.query(
        `SELECT u.* FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = $1 AND s.expires_at > NOW()`,
        [token],
      );
      if (res.rows[0]) {
        req.user = mapUserRow(res.rows[0]);
        req.authToken = token;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk melanjutkan.' });
    return;
  }
  next();
}

export function requireRole(role: 'client' | 'jastiper') {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    if (req.user.role !== role) {
      const label = role === 'jastiper' ? 'Jastiper' : 'Penitip (Client)';
      res.status(403).json({ error: `Fitur ini hanya tersedia untuk akun ${label}.` });
      return;
    }
    next();
  };
}
