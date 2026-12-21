import {env} from '../config.js';
import {transaction} from '../repositories/onboarding.js';
import {privateDraft,type Draft} from '../repositories/private-drafts.js';
import {resolveTenantAccessFromToken} from './tenant-access-service.js';
import {communicationActions} from './feature-policy.js';

export async function syncDraft(d:Draft & {token:string}) {
  const resolved=await resolveTenantAccessFromToken({token:d.token,targetInstitutionId:d.institutionId,targetCampusId:d.campusId});
  if (!resolved.ok || resolved.access.profileId!==d.profileId) return {ok:false,error:'Profile unavailable'};
  const {permissions,disabledFeatures,accountId}=resolved.access;
  const allowed=d.kind==='homework'
    ? permissions.includes('homework.manage') && !disabledFeatures.has('COMMUNICATION_HOMEWORK')
    : communicationActions(permissions,disabledFeatures).compose;
  if (!allowed) return {ok:false,error:'Draft access denied'};
  const key=env.STUDENT_PII_SECRET?.trim();
  if (!key || key.length<32) return {ok:false,error:'Server draft encryption not configured'};
  return transaction(client=>privateDraft(client,d,accountId,key));
}
