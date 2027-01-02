import { timingSafeEqual } from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { getAuthContext } from '../services/auth-service.js';
import { placement } from '../repositories/routing.js';
import { mode, profileScope, schoolFor, secret, targets, workerCode } from '../services/routing.js';

function single(values: unknown[]) {
  const present = values.filter(v => v !== undefined && v !== null && v !== '');
  if (present.some(v => typeof v !== 'string') || new Set(present).size > 1) return null;
  return String(present[0] || '');
}

// Central administration never proxies, but still needs the same session/school binding.
const regionalStorage = /^\/v1\/licenses\/storage\/?$/i;
export function centralAdministration(path:string){
  if(regionalStorage.test(path))return false;
  return /^\/v1\/(?:security|software-capabilities|routing|licenses|monitoring|auth\/(?:users|roles|password\/reset\/(?:approvals|approval\/review)))(?:\/|$)/i.test(path)||
    (/^\/v1\/onboarding(?:\/|$)/i.test(path)&&!/^\/v1\/onboarding\/activate\/?$/i.test(path));
}

export function createGateway(config = { mode, secret, workerCode, targets, placement, getAuthContext }): RequestHandler {
  return async (req,res,next) => {
    const admin=centralAdministration(req.path);
    if (config.mode === 'local'&&!admin) return next();
    const worker = config.mode === 'worker';
    const fail = (status: number, error: string) => res.status(status).json({ok:false,error});
    const health = /^\/v1\/(health|ready)\/?$/i.test(req.path);
    if (health) return next();
    const central = (!regionalStorage.test(req.path)&&/^\/v1\/(auth|security|software-capabilities|routing|licenses|onboarding|monitoring)(\/|$)/i.test(req.path))
      || /^\/v1\/invitations\/activate\/?$/i.test(req.path)
      || /^\/v1\/fees\/payment-callback\/[a-f0-9-]+\/?$/i.test(req.path)
      || /^\/(v1\/api|api|v1)\/notifications\/callbacks\/delivery\/?$/i.test(req.path)
      || /^\/uploads\/institution-logos\//i.test(req.path);
    if (central && (worker||!admin)) return worker ? fail(404,'Central endpoint only') : next();
    if (worker) {
      const supplied = Buffer.from(req.get('x-gg-gateway') || '');
      const expected = Buffer.from(config.secret);
      if (!expected.length || supplied.length !== expected.length || !timingSafeEqual(supplied,expected)) {
        return fail(403,'Gateway required');
      }
    } else if (req.get('x-gg-gateway')) return fail(503,'Gateway loop prevented');

    const bearer = req.get('authorization')?.replace(/^Bearer\s+/i,'');
    const token = single([bearer,req.query.token,req.body?.token]);
    const guest=req.method==='POST'&&(/^\/v1\/public-giving\/(campaign|start|status|cancel|pdf|impact|certificate)$/.test(req.path)||
      /^\/v1\/public-admissions\/(info|apply|save|resume|status|upload|pay|accept)$/.test(req.path));
    if (!guest&&!token) return fail(401,'A single session token is required');
    const schoolPath=admin?req.path.match(/^\/v1\/(?:onboarding\/schools|(?:security|software-capabilities)\/(?:capabilities\/)?institutions)\/([^/]+)\//i)?.[1]:undefined;
    const school = single([schoolPath,req.query.institutionId,req.body?.institutionId,req.query.tenantId,req.body?.tenantId]);
    if (school === null || (school && !z.string().uuid().safeParse(school).success)) return fail(400,'Invalid school context');
    try {
      let institution:string|null|undefined=school;
      let profileId='guest';
      if(!guest){
        const tripUpload=req.method==='POST' && req.path==='/v1/transport/position' && token!.startsWith('trip_')
          ? z.object({institutionId:z.string().uuid(),campusId:z.string().uuid(),profileId:z.string().uuid(),
            route:z.string().uuid(),trip:z.string().uuid()}).safeParse(req.body).data:undefined;
        const context = await config.getAuthContext({token:token!},tripUpload);
        if (!context.ok || !context.activeProfile) return fail(401,'Session expired');
        if (context.requiresPasswordChange) return fail(403,'PASSWORD_CHANGE_REQUIRED');
        profileId=context.activeProfile.profileId;
        if(req.method==='POST'&&req.path==='/v1/sync-telemetry/school'){
          // Keep the session pinned to its real active profile.
          const linked=context.profiles.find(p=>p.profileId===req.body?.profileId&&p.tenantId===school);
          institution=linked?.tenantId;
        }else if(req.method==='POST'&&req.path==='/v1/sync-telemetry/workflows'&&req.body?.workspace){
          const target=req.body.workspace;
          if(profileId!==req.body.profileId||school!==context.activeProfile.tenantId)return fail(403,'Profile changed');
          institution=context.profiles.find(p=>p.profileId===target.profileId&&p.tenantId===target.institutionId)?.tenantId;
        }else institution=schoolFor(context.activeProfile,school);
      }
      if (!institution) return fail(403,'Not authorized for institution');
      if(admin)return profileScope.run(profileId,next);
      if (worker && (req.get('x-gg-profile') !== profileId || req.get('x-gg-school') !== institution)) {
        return fail(409,'School context changed');
      }
      const route = await config.placement(institution);
      if (!route?.enabled) return fail(503,'School unavailable');
      if (worker && route.code !== config.workerCode) return fail(409,'School assignment changed');
      if (worker || route.code === 'LOCAL') return guest?next():profileScope.run(profileId, next);
      const origin = config.targets.get(route.code);
      if (!origin) return fail(503,'School server unavailable');
      const url = new URL(origin + req.originalUrl);
      if (url.origin !== origin || url.pathname !== req.path || url.hash) return fail(400,'Invalid request path');
      const headers: Record<string,string> = {
        'x-gg-gateway': config.secret, 'x-gg-profile': profileId, 'x-gg-school': institution,
        'content-type': 'application/json', ...(!guest?{authorization: 'Bearer ' + token}:{})
      };
      const baseline=req.get('X-GG-Rows');
      if((req.method==='GET'||['/v1/timetable/read','/v1/dashboard/landing','/v1/family/rooms','/v1/family/history'].includes(req.path)) && baseline && baseline.length<=4952)headers['X-GG-Rows']=baseline;
      const stream=(req.method==='GET' && req.path==='/v1/notifications/inbox/events') ||
        (req.method==='POST' && req.path==='/v1/transport/live');
      const disconnect=new AbortController();
      if (stream) res.once('close',()=>disconnect.abort());
      const response = await fetch(url, {
        method:req.method, headers, redirect:'error', signal:stream
          ? AbortSignal.any([disconnect.signal,AbortSignal.timeout(270000)]) : AbortSignal.timeout(30000),
        body: ['GET','HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body)
      });
      res.set('Cache-Control','no-store');
      const download=req.path==='/v1/files/read'&&!response.headers.get('content-type')?.includes('application/json');
      if ((download || (stream && response.headers.get('content-type')?.startsWith('text/event-stream'))) && response.ok && response.body) {
        if (download) {
          const type=response.headers.get('content-type')||'';
          if (!/^(image\/(png|jpeg|webp|gif)|application\/(octet-stream|pdf)|audio\/mpeg|video\/mp4)$/.test(type)) return fail(502,'Invalid file response');
          res.set({'Content-Type':type,'Content-Disposition':'attachment','X-Content-Type-Options':'nosniff'});
        } else res.set({'Content-Type':'text/event-stream','X-Accel-Buffering':'no','Cache-Control':'no-store, no-transform'});
        const reader=response.body.getReader();
        await pipeline(async function*(){
          while (true) {
            const chunk=await reader.read();
            if (chunk.done) return;
            yield chunk.value;
          }
        },res);
        return;
      }
      if (req.method === 'HEAD' || response.status === 204) return res.status(response.status).end();
      if(response.ok&&/^\/v1\/(public-giving|giving)\/(pdf|certificate)$/.test(req.path)&&response.headers.get('content-type')?.startsWith('application/pdf'))
        return res.attachment(req.path.endsWith('certificate')?'certificate.pdf':'receipt.pdf').send(Buffer.from(await response.arrayBuffer()));
      if (!response.headers.get('content-type')?.includes('application/json')) return fail(502,'Invalid school server response');
      return res.status(response.status).json(await response.json());
    } catch (error) {
      if (res.destroyed || res.headersSent) return res.end();
      console.error('tenant_route_failed', {mode: config.mode, reason: error instanceof Error ? error.name : 'unknown'});
      return fail(503,'School server unavailable');
    }
  };
}
