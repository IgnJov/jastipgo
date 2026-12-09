import crypto from 'node:crypto';
import { Router } from 'express';
import type { Db } from '../db/connection.js';
import {
  createSession,
  hashPassword,
  mapUserRow,
  requireAuth,
  verifyPassword,
  type AuthedRequest,
} from '../middleware/auth.js';

export function createAuthRouter(db: Db): Router {
  const router = Router();

  router.post('/guest', async (req, res) => {
    const { name, city, phone } = req.body ?? {};
    const cleanName = String(name || 'Tamu JastipGo').trim().slice(0, 60) || 'Tamu JastipGo';
    const cleanCity = String(city || 'Jakarta').trim().slice(0, 60) || 'Jakarta';
    const cleanPhone = String(phone || '').trim().slice(0, 30);
    const guestEmail = `guest-${crypto.randomUUID()}@guest.jastipgo.local`;
    const randomPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));

    const inserted = await db.query(
      `INSERT INTO users (name, email, password_hash, role, city, phone, bio, verified, is_guest)
       VALUES ($1, $2, $3, 'client', $4, $5, '', 0, 1)
       RETURNING *`,
      [cleanName, guestEmail, randomPasswordHash, cleanCity, cleanPhone],
    );

    const userRow = inserted.rows[0];
    const token = await createSession(db, Number(userRow.id));

    res.status(201).json({
      token,
      user: mapUserRow(userRow),
    });
  });

  const isValidPublicEmail = (email: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith('@guest.jastipgo.local');

  router.post('/upgrade-guest', requireAuth, async (req: AuthedRequest, res) => {
    const current = req.user!;
    if (!current.isGuest) {
      res.status(400).json({ error: 'Akun ini sudah terdaftar sebagai akun permanen.' });
      return;
    }

    const { name, email, password, city, phone } = req.body ?? {};
    const cleanName = String(name || current.name).trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const cleanCity = String(city || current.city || 'Jakarta').trim();
    const cleanPhone = String(phone ?? current.phone ?? '').trim();

    if (!cleanName || !isValidPublicEmail(cleanEmail) || cleanPassword.length < 6) {
      res.status(400).json({
        error: 'Nama, email valid, dan kata sandi (min. 6 karakter) wajib diisi.',
      });
      return;
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1 AND id != $2', [
      cleanEmail,
      current.id,
    ]);
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'Email sudah terdaftar. Gunakan email lain atau masuk ke akun Anda.' });
      return;
    }

    const passwordHash = await hashPassword(cleanPassword);
    const updated = await db.query(
      `UPDATE users
       SET name = $1, email = $2, password_hash = $3, city = $4, phone = $5, is_guest = 0
       WHERE id = $6
       RETURNING *`,
      [cleanName, cleanEmail, passwordHash, cleanCity, cleanPhone, current.id],
    );

    res.json({
      user: mapUserRow(updated.rows[0]),
    });
  });

  router.post('/register', async (req, res) => {
    const { name, email, password, role, city, phone, bio } = req.body ?? {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const cleanRole = role === 'jastiper' ? 'jastiper' : 'client';
    const cleanCity = String(city || 'Jakarta').trim();

    if (!cleanName || !isValidPublicEmail(cleanEmail) || cleanPassword.length < 6) {
      res.status(400).json({
        error: 'Nama, email valid, dan kata sandi (min. 6 karakter) wajib diisi.',
      });
      return;
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'Email sudah terdaftar. Silakan masuk dengan akun Anda.' });
      return;
    }

    const passwordHash = await hashPassword(cleanPassword);
    const verified = cleanRole === 'jastiper' ? 1 : 0;
    const inserted = await db.query(
      `INSERT INTO users (name, email, password_hash, role, city, phone, bio, verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [cleanName, cleanEmail, passwordHash, cleanRole, cleanCity, String(phone || ''), String(bio || ''), verified],
    );

    const userRow = inserted.rows[0];
    const token = await createSession(db, Number(userRow.id));

    res.status(201).json({
      token,
      user: mapUserRow(userRow),
    });
  });

  router.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');

    const result = await db.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    const row = result.rows[0];
    if (!row || !(await verifyPassword(cleanPassword, String(row.password_hash)))) {
      res.status(401).json({ error: 'Email atau kata sandi salah.' });
      return;
    }

    const token = await createSession(db, Number(row.id));
    res.json({
      token,
      user: mapUserRow(row),
    });
  });

  router.post('/logout', requireAuth, async (req: AuthedRequest, res) => {
    if (req.authToken) {
      await db.query('DELETE FROM sessions WHERE token = $1', [req.authToken]);
    }
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.user!;
    const heldRes = await db.query<{ held_total: string | number }>(
      `SELECT COALESCE(SUM(paid_amount_idr), 0) AS held_total
       FROM orders
       WHERE jastiper_id = $1 AND escrow_status IN ('DP_HELD', 'HELD')`,
      [user.id],
    );

    res.json({
      user,
      escrowHeldIdr: Number(heldRes.rows[0]?.held_total ?? 0),
    });
  });

  return router;
}
