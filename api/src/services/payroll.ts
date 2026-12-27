import {z} from 'zod';
import {createHash} from 'node:crypto';
import {schools} from '../repositories/timetable.js';
import {campuses} from '../repositories/people-import.js';
import {lock} from '../repositories/enrollment.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {calculate,mark,modes,rights,terms} from './payroll-rules.js';
import * as repo from '../repositories/payroll.js';
import {postPayroll} from '../repositories/accounting.js';

const uuid=z.string().uuid();
const operations={
  attendance:['load','mark'],salary:['load','save','defaults'],self:['load'],run:['load','prepare','publish','cancel']
};
function deny():never {throw new AccessDenied('Staff operation not allowed.');}
function conflict(message:string):never {throw new SetupConflict(message);}
export async function payroll(token:string,action:string,body:unknown){
  const base=z.object({mode:modes});
  const {mode}=base.parse(body);
  const target=action==='schools'?undefined:base.extend({institutionId:uuid}).parse(body).institutionId;
  const s=!target||action==='options'?undefined:base.extend({institutionId:uuid,campusId:uuid,date:z.string().date()}).parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,hrScope:['STAFF_MANAGEMENT']});
  if(!auth.ok) deny();
  const a=auth.access;
  const access=rights(a,mode);
  if(!target) return {schools:await schools(a)};
  const available=await campuses(target,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?a.profileId:undefined);
  if(!s) return {campuses:available};
  if(!operations[mode].includes(action)||!available.some((x:{id:string})=>x.id===s.campusId)||
    !(await resolveFeatureFlag({...s,featureCode:access.feature})).isEnabled) deny();
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  if(mode==='attendance'?s.date>today:!s.date.endsWith('-01')) conflict('Check the selected date.');
  const key=process.env.PAYROLL_SECRET||'';
  if(mode!=='attendance'&&key.length<32) conflict('Configure PAYROLL_SECRET (at least 32 characters) on the server.');
  return transaction(async c=>{
    if(action!=='load') await lock(c,s);
    await repo.audit(c,s,a,mode+'_'+action);
    if(mode==='self') return {rows:await repo.slip(c,s,a,key)};
    const canSetDefaults=mode==='salary'&&(a.isCompanyRole||['SUPER_ADMIN','HR_ADMIN'].includes(a.roleCode));
    if(action==='defaults'){
      if(!canSetDefaults)deny();
      const rate=z.number().finite().min(0).max(1000);
      const d=z.object({mode:z.enum(['MANUAL_COMPONENTS','AUTO_FROM_BASIC']),da:rate,ta:rate,hra:rate,pf:rate,
        version:z.string().max(80).nullable()}).strict().parse((body as {defaults:unknown}).defaults);
      await repo.saveDefaults(c,target,a.accountId,d);
      return {defaults:await repo.defaults(c,target)};
    }
    const frozen=await repo.locked(c,s);
    if(frozen&&action!=='load'&&!['cancel','publish'].includes(action)) conflict('Payroll is locked for this month.');
    if(mode==='attendance'){
      const rows=await repo.register(c,s);
      if(action==='load') return {rows,frozen};
      const {changes}=z.object({changes:z.array(z.object({id:uuid,status:mark,version:z.number().int()})).min(1).max(2000)}).parse(body);
      const index=new Map(rows.map(r=>[r.id,r]));
      for(const item of changes){
        const current=index.get(item.id);
        if(!current||current.status==='Leave'||current.version!==item.version) conflict('Register changed. Reload and check the entries.');
        index.delete(item.id);
      }
      await repo.saveMarks(c,s,a,changes);
      return {};
    }
    if(mode==='salary'){
      const rows=await repo.salaries(c,s,key);
      if(action==='load') return {rows,frozen,canSetDefaults,defaults:await repo.defaults(c,target)};
      const change=z.object({id:uuid,revision:uuid.nullable(),terms}).parse(body);
      if(rows.find(r=>r.id===change.id)?.revision!==change.revision) conflict('Salary changed. Reload first.');
      await repo.salary(c,s,a,change.id,change.terms,key);
      return {};
    }
    const run=await repo.run(c,s,key);
    if(run){
      const review=run.status==='REVIEW';
      const publish=review&&access.publish&&a.accountId!==run.processor;
      const cancel=review&&(access.process||access.publish);
      if(action==='load') return {rows:run.rows,id:run.id,status:run.status,publish,cancel};
      if(!(action==='publish'?publish:action==='cancel'&&cancel)) deny();
      await repo.decide(c,s,a,z.object({id:uuid}).parse(body).id,action==='publish');
      if(action==='publish') await postPayroll(c,s.institutionId,s.campusId,run.id,key);
      return {};
    }
    const rows=(await repo.month(c,s,key)).map(calculate);
    const version=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    const ready=access.process&&!frozen&&s.date.slice(0,7)<today.slice(0,7)&&rows.length>0&&!rows.some(x=>x.issue);
    if(action==='load') return {rows,status:'Preview',ready,version};
    if(action!=='prepare'||!access.process) deny();
    if(!ready||z.object({version:z.string()}).parse(body).version!==version) conflict('Reload and resolve all issues for a completed month.');
    return {id:await repo.processRun(c,s,a,rows,key)};
  });
}
