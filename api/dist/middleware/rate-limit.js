const buckets = new Map();
function nowMs() {
    return Date.now();
}
function resolveIp(req) {
    const xff = String(req.headers['x-forwarded-for'] || '').trim();
    if (xff)
        return xff.split(',')[0].trim();
    return String(req.ip || 'unknown').trim();
}
function buildKey(req, bucketKey) {
    const ip = resolveIp(req);
    return `${bucketKey}::${ip}`;
}
export function createSimpleRateLimiter(input) {
    const windowMs = Math.max(1_000, Number(input.windowMs || 60_000));
    const maxHits = Math.max(1, Number(input.maxHits || 10));
    const message = String(input.message || 'Too many requests. Please try again later.');
    const bucketKey = String(input.bucketKey || 'default');
    return (req, res, next) => {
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
