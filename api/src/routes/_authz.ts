import type { Request, Response } from 'express';
import { hasAnyPermission, resolveTenantAccessFromToken } from '../services/tenant-access-service.js';
import type { TenantAccessProfile } from '../services/tenant-access-service.js';

export function resolveToken(req: Request): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.token || '').trim();
}

export async function requireModuleAccess(
  req: Request,
  res: Response,
  input: {
    moduleName: string;
    viewAnyOf: string[];
    manageAnyOf: string[];
  }
): Promise<
  | {
      token: string;
      access: TenantAccessProfile;
      canManage: boolean;
    }
  | null
> {
  const token = resolveToken(req);
  if (!token) {
    res.status(400).json({ ok: false, error: 'Token is required' });
    return null;
  }

  const resolved = await resolveTenantAccessFromToken({ token });
  if (!resolved.ok) {
    res.status(401).json(resolved);
    return null;
  }

  const canView = hasAnyPermission(resolved.access.permissions, input.viewAnyOf);
  if (!canView) {
    res.status(403).json({ ok: false, error: `Not allowed to view ${input.moduleName}` });
    return null;
  }

  const canManage = hasAnyPermission(resolved.access.permissions, input.manageAnyOf);
  return {
    token,
    access: resolved.access,
    canManage
  };
}
