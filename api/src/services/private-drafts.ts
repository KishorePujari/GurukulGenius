import {env} from '../config.js';
import {transaction} from '../repositories/onboarding.js';
import {privateDraft,type Draft} from '../repositories/private-drafts.js';
import {resolveTenantAccessFromToken} from './tenant-access-service.js';
import {communicationActions} from './feature-policy.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import type {Client} from '../repositories/people-import.js';

export function canDraft(a:TenantAccessProfile,kind:Draft['kind']){
  return kind==='homework'
    ? a.permissions.includes('homework.manage') && !a.disabledFeatures.has('HOMEWORK') && !a.disabledFeatures.has('COMMUNICATION_HOMEWORK')
    : communicationActions(a.permissions,a.disabledFeatures).compose;
}

export function storeDraft(client:Client,d:Draft,a:TenantAccessProfile){
  const key=env.STUDENT_PII_SECRET?.trim();
  if(!key||key.length<32)throw new Error('Server draft encryption not configured');
  return privateDraft(client,{...d,role:a.roleCode},a.accountId,key);
}

export async function syncDraft(d:Draft & {token:string}) {
  const resolved=await resolveTenantAccessFromToken({token:d.token,targetInstitutionId:d.institutionId,targetCampusId:d.campusId});
  if (!resolved.ok || resolved.access.profileId!==d.profileId) return {ok:false,error:'Profile unavailable'};
  if (!canDraft(resolved.access,d.kind)) return {ok:false,error:'Draft access denied'};
  const key=env.STUDENT_PII_SECRET?.trim();
  if (!key || key.length<32) return {ok:false,error:'Server draft encryption not configured'};
  return transaction(client=>storeDraft(client,d,resolved.access));
}
