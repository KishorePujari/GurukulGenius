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

  const {institutionId,campusId}=req.query;
  if([institutionId,campusId].some(id=>id!==undefined&&(typeof id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)))){
    res.status(400).json({ok:false,error:'Invalid scope'});
    return null;
  }
  const resolved = await resolveTenantAccessFromToken({ token,
    targetInstitutionId:institutionId as string|undefined,targetCampusId:campusId as string|undefined });
  if (!resolved.ok) {
    res.status(resolved.error.includes('authorized for')?403:401).json(resolved);
    return null;
  }

  const canView = hasAnyPermission(resolved.access.permissions, input.viewAnyOf);
  if (!canView || (input.moduleName==='bot' && resolved.access.disabledFeatures.has('BOT_ASSISTANT'))) {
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
