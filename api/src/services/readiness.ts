import { z } from 'zod';
import { facts, recordChange } from '../repositories/readiness.js';
import { SetupConflict, transaction } from '../repositories/onboarding.js';
import { mode, targets } from './routing.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

import { env } from '../config.js';
import { pilotFacts,signOff } from '../repositories/pilot.js';
import { enforced,pilotReview,releaseKey,watch } from './pilot.js';

export const changeSchema = z.union([z.object({
  action:z.enum(['START','REVIEW','LAUNCH','SUSPEND','RESUME','ARCHIVE']),
  version:z.number().int().nonnegative(),release:z.string().max(160).optional()
}).strict(),z.object({
  action:z.literal('ACCEPT'),version:z.number().int().nonnegative(),
  release:z.string().max(160),item:z.string().max(32),
  reference:z.string().regex(/^[A-Z]{2,12}-[0-9]{1,8}$/).nullable()
}).strict()]);

export function evaluate(row:Record<string,any>, manage:boolean,pilot?:ReturnType<typeof pilotReview>) {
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
    check('server_routing','Server assignment: '+row.server,route),
    ...(pilot?.checks??[])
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
    state,score,ready,checks,actions,version:row.version,corporate:row.corporate,pilot};
}

export function readiness(actor:TenantAccessProfile,id:string,change?:z.infer<typeof changeSchema>) {
  const manage = actor.isCompanyRole && actor.permissions.includes('onboarding.lifecycle.manage');
  return transaction(async client=>{
    const row = await facts(client,id,Boolean(change));
    async function review(data:typeof row) {
      if(!enforced || data.corporate || (['LIVE','SUSPENDED','ARCHIVED'].includes(data.state) && !data.pilot_release))
        return evaluate(data,manage);
      const facts=await pilotFacts(client,id,data.pilot_release||releaseKey(data.server),env.DEMO_INSTITUTION_CODE);
      return evaluate(data,manage,pilotReview(data,facts,manage,await watch(data.server)));
    }
    // Suspending access must not depend on the health of the monitoring database.
    const current = change?.action==='SUSPEND' ? evaluate(row,manage) : await review(row);
    if (!change) return current;
    const pilot=current.pilot;
    if(change.action==='ACCEPT'){
      const item=pilot?.items.find(i=>i.key===change.item);
      if(!pilot?.editable || change.version!==row.version || change.release!==pilot.release ||
         !item || Boolean(item.reference)===Boolean(change.reference)) throw new SetupConflict('Refresh the pilot checklist.');
      await signOff(client,id,pilot.release,item.key,change.reference,actor.profileId);
      await recordChange(client,actor,id,row.state,row.state,change.reference?'ACCEPT':'REVOKE',change.version,
        {release:pilot.release,item:item.key,reference:change.reference});
      return review(await facts(client,id));
    }
    if (change.version!==row.version || !current.actions.includes(change.action) ||
        (change.action==='LAUNCH' && pilot && change.release!==pilot.release)) {
      throw new SetupConflict('Action unavailable. Refresh and check the required items.');
    }
    const state = {START:'ONBOARDING',REVIEW:'ONBOARDING',LAUNCH:'LIVE',
      SUSPEND:'SUSPENDED',RESUME:'LIVE',ARCHIVE:'ARCHIVED'}[change.action];
    await recordChange(client,actor,id,row.state,state,change.action,change.version,
      change.action==='LAUNCH' && pilot?{release:pilot.release}:undefined);
    const saved=await facts(client,id);
    return change.action==='SUSPEND'?evaluate(saved,manage):review(saved);
  });
}
