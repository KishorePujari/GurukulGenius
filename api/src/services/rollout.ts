import type {DeviceReport} from './device-intelligence.js';
import {current,read,restrictions,sign,type Policy} from './compatibility.js';
import {evidence} from '../repositories/device-intelligence.js';
import {observe} from '../repositories/rollout.js';

export const serious=['storage_unavailable','sync_failed','expiry_risk','runtime_error','push_registration_failed'] as const;
const day=86400000;

// Only reverse a single expansion. Never reverse a restore, a change of
// audience or an emergency stop bundled with another edit.
export function expansion(before:Policy,after:Policy){
  if(!after.reason?.startsWith('Edit: ') || before.rules.length!==after.rules.length)return;
  const changed=after.rules.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(before.rules[i]));
  if(changed.length!==1)return;
  const rule=changed[0], prior=before.rules[after.rules.indexOf(rule)];
  if(rule.platform==='web'||rule.feature==='diagnostics'||prior.percent>=rule.percent)return;
  if(JSON.stringify({...prior,percent:rule.percent})===JSON.stringify(rule))return rule;
}

let previous:Promise<Policy>|undefined,forVersion=0;
export async function exposed(report:DeviceReport){
  if(!report.revision)return false;
  const active=await current();
  if(active.version!==report.revision||!active.published||Date.now()-Date.parse(active.published)>day)return false;
  if(!previous||forVersion!==active.version){
    forVersion=active.version;
    previous=read(active.version-1).catch(error=>{previous=undefined;throw error;});
  }
  const before=await previous;
  const rule=expansion(before,active);
  if(!rule)return false;
  const blocked=(policy:Policy)=>restrictions(policy,report.institutionId,report.profileId).some(r=>
    r.feature===rule.feature && (r.platform==='all'||r.platform===report.platform) &&
    (r.maker==='all'||r.maker===report.maker) &&
    (!r.minOS||report.os>=r.minOS)&&(!r.maxOS||report.os<=r.maxOS)&&
    (!r.minBuild||report.build>=r.minBuild)&&(!r.maxBuild||report.build<=r.maxBuild));
  return blocked(before)&&!blocked(active);
}

export async function watchRollout():Promise<string[]>{
  const active=await read();
  if(!active.published)return [];
  const age=Date.now()-Date.parse(active.published);
  if(age<0)throw Error('Invalid publication time');
  const alert='Compatibility rollout automatically reversed';
  if(active.reason?.startsWith('Automatic rollback:'))return age<3600000?[alert]:[];
  if(!active.reason?.startsWith('Edit: ')||age>day*2)return [];
  const before=await read(active.version-1);
  const rule=expansion(before,active);
  if(!rule)return [];
  const counts=await evidence(active.version,active.published,rule.institutionId,serious);
  const breach=counts.samples>=20 && counts.failures>=5 && counts.failures*5>=counts.samples &&
    counts.schools>=(rule.institutionId?1:2);
  const reversal={version:active.version+1,policy:JSON.stringify(before.rules),
    reason:'Automatic rollback: v'+active.version+' to v'+before.version+' ('+rule.feature+')'};
  const state=await observe(active.version,rule.feature,rule.institutionId,counts,breach,
    {...reversal,signature:sign(reversal)});
  if(state==='rolled_back')return [alert];
  if(state==='warning')return ['Compatibility rollout failure threshold exceeded'];
  return [];
}
