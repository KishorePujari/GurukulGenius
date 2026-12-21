import { Router } from 'express';
import { z } from 'zod';
import { resolveToken } from './_authz.js';
import { resolveTenantAccessFromToken } from '../services/tenant-access-service.js';
import { canRoute, changeRoute, codeSchema, listRoutes, mode } from '../services/routing.js';

const server = z.object({ code: codeSchema, region: z.string().trim().min(1).max(80), enabled: z.boolean() }).strict();
const assignment = z.object({ code: codeSchema, institutionId: z.string().uuid(), version: z.number().int().nonnegative() }).strict();
export const routingRouter = Router();
routingRouter.use(async (req,res,next) => {
  try {
    const result = await resolveTenantAccessFromToken({ token: resolveToken(req) });
    if (!result.ok) return res.status(401).json(result);
    const { access } = result;
    res.set('Cache-Control','no-store');
    if (req.method === 'GET' && req.path === '/context') {
      return res.json({ok: true, profileId: access.profileId, institutionId: access.tenantId});
    }
    if (!canRoute(access)) return res.status(403).json({ok:false,error:'Company routing access required'});
    if (mode !== 'gateway') return res.status(503).json({ok:false,error:'Enable gateway mode to configure routing.'});
    if (req.method === 'GET' && req.path === '/registry') return res.json({ok:true, ...await listRoutes()});
    const schema = req.path === '/servers' ? server : req.path === '/assignments' ? assignment : null;
    if (!schema || req.method !== 'PUT') return next();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ok:false,error:'Invalid routing settings'});
    if (!await changeRoute(access, parsed.data)) {
      return res.status(409).json({ok:false,error:'Assignment changed or server unavailable or in use. Refresh and try again.'});
    }
    return res.json({ok:true});
  } catch {
    return res.status(503).json({ok:false,error:'Routing registry unavailable'});
  }
});
