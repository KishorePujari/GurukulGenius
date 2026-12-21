import { z } from 'zod';
import { facts, recordChange } from '../repositories/readiness.js';
import { SetupConflict, transaction } from '../repositories/onboarding.js';
import { mode, targets } from './routing.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

export const changeSchema = z.object({
  action:z.enum(['START','REVIEW','LAUNCH','SUSPEND','RESUME','ARCHIVE']),
  version:z.number().int().nonnegative()
}).strict();

export function evaluate(row:Record<string,any>, manage:boolean) {
  const route = row.routed && (row.server==='LOCAL' || (mode==='gateway' && targets.has(row.server)));
  const check = (key:string,label:string,done:boolean,required=true) => ({key,label,done:Boolean(done),required});
  const checks = [
    check('institution_management','Institution is active',row.active),
    check('branding','Logo and short name',row.branding,false),
    check('campus_management','Active campus',row.campus),
    check('year','Current academic year',row.year),
    check('users','Active administrator',row.admin && (!row.job || row.activated)),
    check('courses_master','Current-year class with a section',row.classes),
    check('subjects_master','Active subject',row.subjects),
    check('teacher','Active teacher login',row.teacher,false),
    check('students','Enrolled student with a parent record',row.students,false),
    check('institution_config','Feature settings reviewed',row.reviewed),
    check('server_routing','Server assignment: '+row.server,route)
  ];
  const score = Math.round(100*checks.filter(c=>c.done).length/checks.length);
  const ready = checks.every(c=>!c.required || c.done);
  const state = row.state==='ONBOARDING' && ready ? 'READY' : row.state;
  const actions:string[] = [];
  if (manage && !row.corporate) {
    if (state==='DRAFT') actions.push('START');
    if (state==='ONBOARDING' && !row.reviewed) actions.push('REVIEW');
    if (state==='READY') actions.push('LAUNCH');
    if (state==='LIVE') actions.push('SUSPEND');
    if (state==='SUSPENDED') actions.push('RESUME','ARCHIVE');
  }
  return {id:row.id,code:row.code,name:row.name,job:row.job,activated:row.activated,
    state,score,ready,checks,actions,version:row.version,corporate:row.corporate};
}

export function readiness(actor:TenantAccessProfile,id:string,change?:z.infer<typeof changeSchema>) {
  const manage = actor.isCompanyRole && actor.permissions.includes('onboarding.lifecycle.manage');
  return transaction(async client=>{
    const row = await facts(client,id,Boolean(change));
    const current = evaluate(row,manage);
    if (!change) return current;
    if (change.version!==row.version || !current.actions.includes(change.action)) {
      throw new SetupConflict('Action unavailable. Refresh and check the required items.');
    }
    const state = {START:'ONBOARDING',REVIEW:'ONBOARDING',LAUNCH:'LIVE',
      SUSPEND:'SUSPENDED',RESUME:'LIVE',ARCHIVE:'ARCHIVED'}[change.action];
    await recordChange(client,actor,id,row.state,state,change.action,change.version);
    return evaluate(await facts(client,id),manage);
  });
}
