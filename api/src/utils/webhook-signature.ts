import crypto from 'node:crypto';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function stableSerialize(value: unknown): string {
  if (value == null) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableSerialize(item)).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize(obj[k])}`).join(',')}}`;
}

function parseSignatureHeader(header: string): { timestamp: string; signature: string } | null {
  const raw = cleanText(header);
  if (!raw) return null;
  const parts = raw.split(',').map((part) => part.trim()).filter(Boolean);
  let timestamp = '';
  let signature = '';
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 't') timestamp = value;
    if (key === 'v1') signature = value;
  }
  if (!timestamp || !signature) return null;
  return { timestamp, signature };
}

export function createWebhookSignature(secret: string, payload: unknown, timestamp: string): string {
  const body = stableSerialize(payload);
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function verifyWebhookSignature(input: {
  signatureHeader: string;
  secret: string;
  payload: unknown;
  maxAgeSeconds?: number;
  now?: Date;
}): boolean {
  const parsed = parseSignatureHeader(input.signatureHeader);
  if (!parsed) return false;
  const secret = cleanText(input.secret);
  if (!secret) return false;

  const now = input.now || new Date();
  const maxAge = Math.max(10, Number(input.maxAgeSeconds || 300));
  const tsNum = Number(parsed.timestamp);
  if (!Number.isFinite(tsNum)) return false;
  if (Math.abs(Math.floor(now.getTime() / 1000) - Math.floor(tsNum)) > maxAge) return false;

  const expected = createWebhookSignature(secret, input.payload, parsed.timestamp);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(parsed.signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

