export function statusFromAccessError(error: string, fallback = 400): number {
  const text = String(error || '').toLowerCase();
  if (text.includes('password_change_required')) return 403;
  if (text.includes('allowed') || text.includes('authorized') || text.includes('permission')) return 403;
  if (text.includes('token') || text.includes('session') || text.includes('expired') || text.includes('unauthorized')) {
    return 401;
  }
  return fallback;
}
