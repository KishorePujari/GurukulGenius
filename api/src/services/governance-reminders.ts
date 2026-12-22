import {transaction} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import {claim,finish,type Scope} from '../repositories/governance.js';
import {recipient} from '../repositories/executive-reporting.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {resolveProfileAccess} from './tenant-access-service.js';
import {communicationActions} from './feature-policy.js';
import {allowed} from './governance.js';
import {AccessDenied} from './timetable.js';

const code='GOVERNANCE_DUE';
type Job=Scope&{id:string;profileId:string;due:string;days:number;last_notice:string|null};
export function reminder(due:string,days:number,last:string|null){
  const milestones=[30,7,1,0,-1];
  const date=(n:number)=>new Date(Date.parse(due)-n*86400000).toISOString().slice(0,10);
  const reached=milestones.filter(n=>days<=n).at(-1);
  const future=milestones.find(n=>days>n);
  const notice=reached===undefined?null:date(reached);
  return {send:!!notice&&(!last||last<notice),notice,next:future===undefined?null:date(future)};
}
export async function deliver(c:Client,j:Job,role:string){
  const r=reminder(j.due,j.days,j.last_notice);
  if(r.send){
    const when=j.days<0?'is overdue':j.days===0?'is due today':'is due in '+j.days+' day'+(j.days===1?'':'s');
    await enqueue(c,j,[j.profileId],'Compliance deadline','An assigned item '+when+'. Review it in Governance.',
      {role,code,sender:'Governance',deepLink:'governance.html',priority:j.days<=1?'HIGH':'NORMAL'});
  }
  await finish(c,j,r.send?'Queued':'Scheduled',r.send?r.notice:j.last_notice,r.next);
  return r.send;
}
async function run(c:Client,j:Job){
  if(!reminder(j.due,j.days,j.last_notice).send)return deliver(c,j,'');
  const p=j.profileId&&await recipient(c,j,code);
  if(!p)throw new AccessDenied('Inactive recipient');
  const auth=await resolveProfileAccess({targetInstitutionId:j.institutionId,targetCampusId:j.campusId??undefined},
    {accountId:p.accountId,activeProfile:p});
  if(!auth.ok||!communicationActions(auth.access.permissions,auth.access.disabledFeatures).inbox)
    throw new AccessDenied('Inbox unavailable');
  await allowed(c,auth.access,j);
  const rule=await policy(c,j,code,p.roleCode);
  const prefs=new Map<string,boolean>();
  if(p.preference!=null)prefs.set(code,p.preference);
  if(!rule||!resolvePreference(rule.catalog,{roleCode:p.roleCode,institutionId:j.institutionId},
    rule.defaults,rule.policies,rule.flags,prefs).enabled)throw new AccessDenied('Muted');
  return deliver(c,j,p.roleCode);
}
export async function processGovernance(limit:number){
  let processed=0,queued=0;
  while(processed<limit){
    const sent=await transaction(async c=>{
      const j=await claim(c);
      if(!j)return null;
      try{return await run(c,j);}
      catch(e){
        const paused=e instanceof AccessDenied;
        if(!paused)console.error('governance_reminder_failed',{code:(e as {code?:string}).code});
        await finish(c,j,paused?'Paused':'Retry',j.last_notice,null);
        return false;
      }
    });
    if(sent===null)break;
    processed++;
    if(sent)queued++;
  }
  if(processed)console.log('[governance]',{processed,queued});
  return processed;
}
