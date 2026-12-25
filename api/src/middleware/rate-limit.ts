import type { Request, Response, NextFunction } from 'express';

type RateLimitBucket = {
  windowStartMs: number;
  count: number;
};

const buckets = new Map<string, RateLimitBucket>();

// The disposable release suite represents many independent clients on one loopback IP.
export function resetFixtureBuckets() {
  if (process.env.NODE_ENV !== 'test' || !/^\/tmp\/gg-ci-\w+$/.test(process.env.RELEASE_FIXTURE || ''))
    throw new Error('Release fixture required');
  buckets.clear();
}

function nowMs(): number {
  return Date.now();
}

function resolveIp(req: Request): string {
  return String(req.ip || 'unknown').trim();
}

function buildKey(req: Request, bucketKey: string): string {
  const ip = resolveIp(req);
  return `${bucketKey}::${ip}`;
}

export function createSimpleRateLimiter(input: {
  bucketKey: string;
  windowMs: number;
  maxHits: number;
  message?: string;
}) {
  const windowMs = Math.max(1_000, Number(input.windowMs || 60_000));
  const maxHits = Math.max(1, Number(input.maxHits || 10));
  const message = String(input.message || 'Too many requests. Please try again later.');
  const bucketKey = String(input.bucketKey || 'default');

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = buildKey(req, bucketKey);
    const current = buckets.get(key);
    const now = nowMs();

    if (!current || now - current.windowStartMs >= windowMs) {
      buckets.set(key, { windowStartMs: now, count: 1 });
      next();
      return;
    }

    current.count += 1;
    buckets.set(key, current);
    if (current.count > maxHits) {
      res.status(429).json({ ok: false, error: message });
      return;
    }
    next();
  };
}

