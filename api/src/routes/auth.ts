import { Router } from 'express';
import { z } from 'zod';
import { changePassword, getAuthContext, listActiveRoles, loginWithPassword, requestLoginOtp, selectActiveProfile, verifyLoginOtp } from '../services/auth-service.js';
import { getEffectiveAccessSnapshot } from '../services/tenant-access-service.js';

export const authRouter = Router();

authRouter.get('/', (_req, res) => {
  res.json({ ok: true, module: 'auth', message: 'ready' });
});

const loginSchema = z.object({
  mobile: z.string().min(10).max(15),
  password: z.string().min(6).max(120)
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  }

  const out = await loginWithPassword(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const otpSchema = z.object({
  mobile: z.string().min(10).max(15),
  otp: z.string().min(4).max(8)
});

const otpRequestSchema = z.object({
  mobile: z.string().min(10).max(15)
});

authRouter.post('/otp/request', async (req, res) => {
  const parsed = otpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  }

  const out = await requestLoginOtp(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.post('/otp/verify', async (req, res) => {
  const parsed = otpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  }

  const out = await verifyLoginOtp(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

const selectSchema = z.object({
  token: z.string().min(10),
  profileId: z.string().uuid()
});

authRouter.post('/profile/select', async (req, res) => {
  const parsed = selectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  }

  const out = await selectActiveProfile(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.get('/me/context', async (req, res) => {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || String(req.query.token || '').trim();
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const out = await getAuthContext({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.get('/roles', async (req, res) => {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || String(req.query.token || '').trim();
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const out = await listActiveRoles({ token });
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});

authRouter.get('/me/effective-access', async (req, res) => {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || String(req.query.token || '').trim();
  if (!token) return res.status(400).json({ ok: false, error: 'Token is required' });

  const out = await getEffectiveAccessSnapshot({ token });
  if (!out.ok) {
    const status = String(out.error || '').toLowerCase().includes('allowed') ? 403 : 401;
    return res.status(status).json(out);
  }
  return res.json(out);
});

const changePasswordSchema = z.object({
  token: z.string().min(10),
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(120)
});

authRouter.post('/password/change', async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: 'Invalid request payload' });
  }

  const out = await changePassword(parsed.data);
  if (!out.ok) return res.status(401).json(out);
  return res.json(out);
});
