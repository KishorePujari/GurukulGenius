import type {RequestHandler} from 'express';
import {getAuthContext} from '../services/auth-service.js';
import {current,restrictions,type Feature} from '../services/compatibility.js';
import {schoolFor} from '../services/routing.js';
import {z} from 'zod';

const id=z.string().uuid();
const gps=z.object({institutionId:id,campusId:id,route:id,trip:id,profileId:id});

// Runs at the central entry point before proxying. Device-specific restrictions
// are compatibility hints only, never a substitute for regional authorization.
export const compatibilityGate:RequestHandler=async(req,res,next)=>{
  const path=req.path.toLowerCase().replace(/\/$/,'');
  const token=req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  const upload=path==='/v1/transport/position' && token?.startsWith('trip_') && req.body?.stop!==true;
  let feature:Feature;
  if(path==='/v1/transport/sharing'||upload)feature='nativeGps';
  else if(path==='/v1/transport/live')feature='liveTransport';
  else if(path==='/v1/sync-telemetry/device')feature='diagnostics';
  else if(/^\/(v1|api|v1\/api)\/notifications\/inbox\/events$/.test(path))feature='liveInbox';
  else if((req.method==='GET'||['/v1/timetable/read','/v1/dashboard/landing','/v1/family/rooms','/v1/family/history'].includes(path))&&req.get('X-GG-Rows'))feature='rowSync';
  else return next();
  const stop=()=>{
    if(feature==='rowSync'){
      if(path==='/v1/dashboard/landing'&&req.get('X-GG-Rows')?.startsWith('d1'))req.headers['x-gg-rows']='d1';
      else delete req.headers['x-gg-rows'];
      return next();
    }
    res.status(403).json({ok:false,error:'This feature is temporarily paused.',code:'FEATURE_PAUSED'});
  };
  try{
    const policy=await current();
    if(!policy.rules.some(rule=>rule.platform==='all'&&rule.feature===feature&&rule.percent<100))return next();
    if(!token)return stop();
    const ctx=await getAuthContext({token},upload?gps.safeParse(req.body).data:undefined);
    if(!ctx.ok||!ctx.activeProfile)return stop();
    const requested=feature==='liveInbox'||feature==='diagnostics'?'':String(
      (req.method==='GET'?req.query.institutionId:req.body?.institutionId)||'').toLowerCase();
    const school=schoolFor(ctx.activeProfile,requested);
    if(!school||restrictions(policy,school,ctx.activeProfile.profileId)
      .some(rule=>rule.feature===feature&&rule.platform==='all'))return stop();
    next();
  }catch{return stop();}
};
