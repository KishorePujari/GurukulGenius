import {z} from 'zod';
import {getAuthContext} from './auth-service.js';
import {transaction} from '../repositories/onboarding.js';
import {savePins} from '../repositories/navigation.js';

export const navigationInput=z.object({
  institutionId:z.string().uuid(),campusId:z.string().uuid().nullable(),profileId:z.string().uuid(),
  pins:z.array(z.string().regex(/^[a-z][a-z0-9_]{0,63}$/)).max(5).refine(keys=>new Set(keys).size===keys.length)
}).strict();

export async function updateNavigation(token:string,input:z.infer<typeof navigationInput>){
  const ctx=await getAuthContext({token});
  if(!ctx.ok||ctx.requiresPasswordChange||!ctx.activeProfile)return false;
  const p=ctx.activeProfile;
  if(p.profileId!==input.profileId||p.tenantId!==input.institutionId||p.campusId!==input.campusId)return false;
  return transaction(c=>savePins(c,{...p,accountId:ctx.accountId},input.pins));
}
