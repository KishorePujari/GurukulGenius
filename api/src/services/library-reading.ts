import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {sections,type Scope} from '../repositories/enrollment.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {members,audit} from '../repositories/library.js';
import * as repo from '../repositories/library-reading.js';
import {AccessDenied} from './timetable.js';

const id=z.string().uuid();
const link=z.string().trim().max(2048).url().refine(value=>{
  try {
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password;
  } catch {return false;}
},'Provide an HTTPS link without credentials.');
const pdf=z.string().max(6990508).regex(/^[A-Za-z0-9+/]+={0,2}$/).refine(value=>{
  if (value.length>6990508) return false;
  const bytes=Buffer.from(value,'base64');
  return bytes.length<=5242880&&bytes.subarray(0,5).toString()==='%PDF-'&&bytes.subarray(-1024).includes('%%EOF');
},'Choose a PDF up to 5 MiB.');
export const resourceSchema=z.object({book:id,audience:z.enum(['Campus','Staff','Section']),
  section:id.optional(),url:link.optional(),pdf:pdf.optional()})
  .refine(x=>!!x.pdf!==!!x.url,'Provide one PDF or HTTPS link.')
  .refine(x=>(x.audience==='Section')===!!x.section,'Select the target section.');
export type Resource=z.infer<typeof resourceSchema>;

export async function reading(c:Client,s:Scope,a:TenantAccessProfile,reader:repo.Reader,action:string,body:unknown) {
  const {book}=z.object({book:id}).parse(body);
  const actor=a.profileId;
  function deny():never {throw new AccessDenied('Reading resource unavailable in this context.');}
  if (action==='open') {
    const item=await repo.open(c,s,reader,book);
    if (!item) deny();
    await audit(c,s,a,action,book,{});
    return {url:item.url as string|null,pdf:item.pdf as string|null};
  }
  if (action==='progress'||action==='current') {
    if (!reader.student||a.roleCode!=='STUDENT') deny();
    const current=await repo.current(c,s,book,reader.student);
    if (action==='current') return {current};
    const p=z.object({percentage:z.number().int().min(0).max(100),revision:z.number().int().nonnegative()}).parse(body);
    if (current.revision!==p.revision||!await repo.progress(c,s,book,reader.student,p.percentage,p.revision))
      throw new SetupConflict('This record changed. Refresh and reopen progress.');
    await audit(c,s,a,action,book,{student:reader.student,percentage:p.percentage});
    return {id:book};
  }
  if (!reader.manage) deny();
  if (action==='resource') {
    const p=resourceSchema.parse(body);
    if (p.section&&!(await sections(c,s)).some(x=>x.current&&x.id===p.section)) deny();
    if (!await repo.resource(c,s,p,actor)) deny();
    await audit(c,s,a,action,book,{audience:p.audience,section:p.section,type:p.pdf?'PDF':'Link'});
  } else if (action==='hide') {
    if (!await repo.hide(c,s,book,actor)) deny();
    await audit(c,s,a,action,book,{});
  } else if (action==='recommend') {
    const p=z.object({student:id,reason:z.string().trim().min(1).max(240)}).parse(body);
    if (!(await members(c,s,'',{kind:'Student',borrower:p.student})).length||
        !await repo.recommend(c,s,book,p.student,p.reason,actor)) deny();
    await audit(c,s,a,action,book,{student:p.student});
  } else deny();
  return {id:book};
}
