import { Router } from 'express';
import {resolveToken} from './_authz.js';
import {ZodError} from 'zod';
import {dashboard} from '../services/dashboard.js';
import {dashboardPatch} from '../middleware/row-sync.js';
import {getAuthContext} from '../services/auth-service.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from '../services/timetable.js';

export const dashboardRouter = Router();

dashboardRouter.route(['/', '/:action']).all(async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const legacy=req.method==='GET'&&req.path==='/';
    if(!legacy&&req.method!=='POST')return res.sendStatus(405);
    const token=legacy?resolveToken(req):req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if(!token)return res.sendStatus(401);
    let input=req.body;
    if(legacy){
      const ctx=await getAuthContext({token});
      if(!ctx.ok||!ctx.activeProfile)return res.sendStatus(401);
      input={institutionId:ctx.activeProfile.tenantId,profileId:ctx.activeProfile.profileId};
    }
    const out=await dashboard(token,req.params.action||'landing',input);
    const baseline=req.get('X-GG-Rows');
    if(req.params.action==='landing'&&baseline?.startsWith('d1')){
      return res.json(dashboardPatch(out,baseline,[input.institutionId,input.profileId,input.campusId||'',input.studentId||'']));
    }
    return res.json({ok:true,module:'dashboard',...out});
  }catch(error){
    const fail=(status:number,message:string)=>res.status(status).json({ok:false,error:message});
    if(error instanceof AccessDenied)return fail(403,error.message);
    if(error instanceof SetupConflict)return fail(409,error.message);
    if(error instanceof ZodError)return fail(400,'Check the selected widgets and actions.');
    console.error('dashboard_failed',{code:(error as {code?:string}).code});
    return fail(503,'Dashboard temporarily unavailable.');
  }
});
