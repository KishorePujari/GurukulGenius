import { configuredChannels } from './invite-provider.js';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config.js';
import { transaction, SetupConflict } from '../repositories/onboarding.js';
import { accept, admittedParent, enabled, issue, revoke, selected, type Scope } from '../repositories/invitations.js';
import { campuses, type Client } from '../repositories/people-import.js';
import type { TenantAccessProfile } from './tenant-access-service.js';
import type { activationSchema } from './onboarding.js';

export const channel = z.enum(['MANUAL','EMAIL','SMS']);
export const selection = z.array(z.object({id:z.string().uuid(),version:z.string().datetime().nullable()}).strict()).min(1).max(25);
const hash = (value:string)=>createHash('sha256').update(value).digest('hex');
export function channels() {
  return configuredChannels(process.env,env.STUDENT_PII_SECRET);
}

export function permitted(actor:Pick<TenantAccessProfile,'permissions'|'disabledFeatures'>,write:boolean) {
  if (['USER_INVITATIONS','USERS_MANAGEMENT'].some(f=>actor.disabledFeatures.has(f))) return false;
  return actor.permissions.includes('invitations.manage') || (!write && actor.permissions.includes('invitations.view'));
}

export async function admissionChannels(client:Client,s:Scope,a:TenantAccessProfile) {
  if (!permitted(a,true) || !a.allowedCampusIds.includes(s.campusId)) return [];
  const restricted=a.roleCodes.includes('CAMPUS_ADMIN')&&!a.isCompanyRole&&
    !a.roleCodes.some(r=>['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(r));
  if (restricted && !(await campuses(s.institutionId,a.allowedCampusIds,a.profileId,client)).some((c:{id:string})=>c.id===s.campusId)) return [];
  if (!await enabled(client,s,false)) return [];
  return channels().filter(m=>m!=='EMAIL');
}

export async function createInvite(client:Client,s:Scope,actor:TenantAccessProfile,contact:any,method:string) {
  const token=randomBytes(32).toString('hex');
  await issue(client,s,actor,contact,hash(token),method,method==='MANUAL'?null:
    JSON.stringify({token,id:contact.source_id,email:contact.email}));
  if (method==='MANUAL') return {token,name:contact.name,role:contact.role_code,masked:'******'+contact.mobile.slice(-4)};
}

export async function inviteAdmittedParent(client:Client,s:Scope,a:TenantAccessProfile,studentId:string,method:string) {
  if (!(await admissionChannels(client,s,a)).includes(method)) return {status:'Unavailable'};
  const contact=await admittedParent(client,s,studentId);
  if (!contact) return {status:'Unavailable'};
  if (contact.status!=='Not invited') return {status:contact.status};
  const link=await createInvite(client,s,a,contact,method);
  return {status:link?'Manual':'Queued',link};
}

export async function changeInvites(s:Scope,actor:TenantAccessProfile,items:z.infer<typeof selection>,method:string,studentId?:string) {
  if (!permitted(actor,true) || (method!=='REVOKE' && !channels().includes(method))) throw new SetupConflict('Action unavailable.');
  return transaction(async client=>{
    if (!await enabled(client,s,false)) throw new SetupConflict('Invitations unavailable.');
    const contacts = await selected(client,s,actor.permissions.includes('invitations.student') && await enabled(client,s,true),items.map(item=>item.id),studentId);
    const links = [];
    for (const contact of contacts) {
      const expected = items.find(item=>item.id===contact.source_id);
      if (!expected || expected.version!==(contact.updated_at?.toISOString()??null) || ['Activated','Linked'].includes(contact.status)) {
        throw new SetupConflict('One or more contacts changed. Refresh and try again.');
      }
      if (method==='REVOKE') {
        if (contact.status!=='Pending') throw new SetupConflict('Only pending invitations can be revoked.');
        await revoke(client,s,actor,contact.invitation_id);
      } else {
        if (method==='EMAIL' && !z.string().email().safeParse(contact.email).success) throw new SetupConflict('A selected record has no valid email.');
        const link=await createInvite(client,s,actor,contact,method);
        if (link) links.push(link);
      }
    }
    return links;
  });
}

export function activate(input:z.infer<typeof activationSchema>) {
  return transaction(client=>accept(client,hash(input.invitation),input.mobile,input.password,input.existing));
}
