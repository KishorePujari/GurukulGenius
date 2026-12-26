import { Router } from 'express';
import { z } from 'zod';
import { campuses, recent } from '../repositories/people-import.js';
import { transaction,SetupConflict } from '../repositories/onboarding.js';
import {plan,settings} from '../services/import-plan.js';
import { ImportError, readWorkbook, template } from '../services/import-workbook.js';
import { mayImport, processRows } from '../services/people-import.js';
import { resolveTenantAccessFromToken } from '../services/tenant-access-service.js';
import { createSimpleRateLimiter } from '../middleware/rate-limit.js';

const scope = z.object({institutionId:z.string().uuid(),kind:z.enum(['staff','students'])}).strict();
const campus = scope.extend({campusId:z.string().uuid()});
const prefs=campus.extend({boardId:z.string().uuid().optional(),method:z.enum(['NONE','MANUAL','SMS']).optional()});
const file = prefs.extend({file:z.string().min(20).max(1400000).regex(/^[a-zA-Z0-9+/]+=*$/)});
export const peopleImport = Router();
peopleImport.post('/:action',createSimpleRateLimiter({bucketKey:'people-import',windowMs:60000,maxHits:60}),async (req,res)=>{
  res.set('Cache-Control','no-store');
  const fail = (status:number,error:string)=>res.status(status).json({ok:false,error});
  try {
    const action = z.enum(['options','template','preview','confirm','history']).parse(req.params.action);
    const {institutionId,kind} = scope.strip().parse(req.body);
    const campusId = action==='options' ? undefined : z.string().uuid().parse(req.body.campusId);
    const auth = await resolveTenantAccessFromToken({
      token:req.get('authorization')?.match(/^Bearer (.+)$/)?.[1] || '',targetInstitutionId:institutionId,
      targetCampusId:campusId,hrScope:kind==='staff'?['STAFF_MANAGEMENT']:undefined
    });
    if (!auth.ok) return fail(403,auth.error);
    const actor = auth.access;
    if (!mayImport(actor,kind)) return fail(403,'Management access required.');
    const campusOnly = actor.roleCodes.includes('CAMPUS_ADMIN') && !actor.isCompanyRole &&
      !actor.roleCodes.some(r=>['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(r));
    const options = await campuses(institutionId,actor.allowedCampusIds,campusOnly?actor.profileId:undefined);
    if (action==='options') return res.json({ok:true,campuses:options});
    if (!campusId || !options.some((c:{id:string})=>c.id===campusId)) return fail(403,'Campus unavailable.');
    const s = {institutionId,campusId,kind,profileId:actor.profileId,accountId:actor.accountId};
    const root=z.string().url().regex(/^https:\/\//).safeParse(process.env.INVITE_WEB_ROOT);
    const activationPage=root.success?new URL('activate_user.html',root.data.replace(/\/?$/,'/')).href:undefined;
    if (action==='history') return res.json({ok:true,rows:await recent(s),settings:await transaction(c=>settings(c,s,actor)),activationPage});
    const {boardId,method}=prefs.strip().parse(req.body);
    const config=await transaction(c=>plan(c,s,actor,boardId,method));
    if (action==='template') return res.json({ok:true,file:await template(kind,config.layout)});
    const data = (action==='confirm'?file.extend({jobId:z.string().uuid(),approved:z.array(z.number().int().min(2).max(501)).max(500).optional()}):file).parse(req.body);
    const rows = await readWorkbook(kind,data.file,config.layout);
    const job = action==='confirm'?req.body.jobId:undefined;
    const result = await transaction(async client=>{
      const current=job?await plan(client,s,actor,boardId,method):config;
      if(current.layout.title!==config.layout.title)throw new ImportError('Template changed. Preview again.');
      return processRows(client,s,rows,job,undefined,current,job?req.body.approved:undefined);
    });
    return res.json({ok:true,...result,activationPage});
  } catch (error) {
    if (error instanceof ImportError) return fail(400,error.message);
    if (error instanceof SetupConflict) return fail(409,error.message);
    if (error instanceof z.ZodError) return fail(400,'Check institution, campus and workbook (maximum 1 MB).');
    const code = (error as {code?:string}).code;
    if (code==='GG001') return fail(409,'Subscription expired or student limit reached. Contact the company administrator.');
    if (code==='23505') return fail(409,'Duplicate record. Preview again.');
    console.error('people_import_failed',{code});
    return fail(503,'Import unavailable. Check recent imports before retrying.');
  }
});
