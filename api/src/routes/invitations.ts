import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { createSimpleRateLimiter } from '../middleware/rate-limit.js';
import { campuses } from '../repositories/people-import.js';
import { enabled,list,schoolsFor } from '../repositories/invitations.js';
import { SetupConflict } from '../repositories/onboarding.js';
import { activationSchema } from '../services/onboarding.js';
import { activate,changeInvites,permitted,selection,channels,channel } from '../services/invitations.js';
import { resolveTenantAccessFromToken } from '../services/tenant-access-service.js';

export const invitations = Router();
const uuid = z.string().uuid();
const scope = z.object({institutionId:uuid,campusId:uuid});
invitations.post('/activate',createSimpleRateLimiter({bucketKey:'invitation-activation',windowMs:60000,maxHits:5}));
invitations.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const fail = (status:number,error:string)=>res.status(status).json({ok:false,error});
  try {
    const action = z.enum(['activate','schools','options','list','issue','revoke']).parse(req.params.action);
    if (action==='activate') {
      await activate(activationSchema.parse(req.body));
      return res.json({ok:true});
    }
    const institutionId = action==='schools'?undefined:uuid.parse(req.body?.institutionId);
    const campusId = ['schools','options'].includes(action)?undefined:uuid.parse(req.body?.campusId);
    const auth = await resolveTenantAccessFromToken({token:req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'',
      targetInstitutionId:institutionId,targetCampusId:campusId});
    if (!auth.ok) return fail(403,auth.error);
    const actor = auth.access;
    if (!permitted(actor,action==='issue'||action==='revoke')) return fail(403,'Invitation permission required.');
    if (!institutionId) return res.json({ok:true,schools:await schoolsFor(actor.tenantId,actor.isCompanyRole)});
    const scoped = actor.roleCodes.includes('CAMPUS_ADMIN') && !actor.isCompanyRole &&
      !actor.roleCodes.some(r=>['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(r));
    const options = await campuses(institutionId,actor.allowedCampusIds,scoped?actor.profileId:undefined);
    if (!campusId) return res.json({ok:true,campuses:options});
    const s = scope.parse(req.body);
    if (!options.some((c:{id:string})=>c.id===campusId) || !await enabled(db,s,false)) return fail(403,'Campus unavailable.');
    const studentId=uuid.optional().parse(req.body.studentId);
    if(studentId&&(!actor.permissions.includes('students.manage')||actor.disabledFeatures.has('STUDENT_MANAGEMENT')||
      ['PARENT','STUDENT','TEACHER'].includes(actor.roleCode)))return fail(403,'Student management permission required.');
    if (action==='list') {
      const page = z.number().int().min(1).max(100000).parse(req.body.page);
      const search = z.string().trim().max(100).parse(req.body.search);
      const status=z.enum(['','Pending','Linked','Activated','Not invited','Revoked','Expired']).default('').parse(req.body.status);
      const rows = await list(s,actor.permissions.includes('invitations.student') && await enabled(db,s,true),search,page,status,studentId);
      return res.json({ok:true,rows:rows.slice(0,25),more:rows.length>25,canManage:permitted(actor,true),channels:channels()});
    }
    const items = selection.parse(req.body.items);
    const links = await changeInvites(s,actor,items,action==='revoke'?'REVOKE':channel.parse(req.body.channel),studentId);
    return res.json({ok:true,links});
  } catch(error) {
    if (error instanceof z.ZodError) return fail(400,'Check the invitation details and password requirements.');
    if (error instanceof SetupConflict) return fail(409,error.message);
    console.error('invitation_failed',{code:(error as {code?:string}).code});
    return fail(503,'Invitations unavailable. Refresh before retrying.');
  }
});
