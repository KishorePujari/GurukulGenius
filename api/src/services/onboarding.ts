import {profileFields,institutionType,activationMethod} from './institution-profile.js';
import {displayName} from './display-name.js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { env } from '../config.js';
import { claim, provision, rotate, SetupConflict, transaction } from '../repositories/onboarding.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

const grades = (count: number) => Array.from({length:count},(_,i)=>'Class '+(i+1));
const early=['Playgroup','Nursery','LKG','UKG'];
export const starters = [
  {code:'SCHOOL',name:'School',classes:[...early,...grades(12)]},
  {code:'PRIMARY',name:'Primary school',classes:[...early,...grades(5)]},
  {code:'PRESCHOOL',name:'Preschool',classes:early},
  {code:'JUNIOR',name:'Junior college',classes:['Class 11','Class 12','PUC 1','PUC 2']},
  {code:'COLLEGE',name:'College',classes:['B.Sc','B.Com','B.A.','B.Tech','MBA']},
  {code:'UNIVERSITY',name:'University',classes:['B.Sc','B.Com','B.A.','B.Tech','MBA','PhD']},
  {code:'TRAINING',name:'Training institute',classes:[]},
  {code:'BLANK',name:'Other institution',classes:[]}
];
export type Starter = typeof starters[number];
const mobile = z.string().trim().regex(/^\d{10,15}$/);
const label = z.string().trim().min(2).max(120);
const text=z.string().trim().max(80);
export const section=z.object({code:text.max(20).optional(),name:text.optional(),displayName:text.optional(),
  capacity:z.number().int().min(1).max(10000).optional()}).strict();
const course=z.object({name:text.min(1),sections:z.array(section).max(50).optional()}).strict();
const choices={
  boardIds:z.array(z.string().uuid()).max(50).optional(),
  classes:z.array(course).max(100).optional()
};
const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/g,' ').toLowerCase();
const unique=(items:string[])=>new Set(items.map(normalize)).size===items.length;
const campus = z.object({
  ...choices,
  campusName:label.transform(displayName),address:label.max(200),city:label.max(80),state:label.max(80),pin:z.string().regex(/^[1-9]\d{5}$/)
}).strict();
import {channels} from './invitations.js';
const schoolFields = campus.extend({
  campusCode:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/).optional(),
  yearCode:z.string().trim().max(20).regex(/^\S+$/).optional(),
  importActivation:activationMethod.optional(),profile:profileFields.optional(),
  requestId:z.string().uuid(), name:label.transform(displayName), shortName:label.max(60), template:institutionType,
  campuses:z.array(campus).max(49).optional(),
  adminName:label.transform(displayName), mobile, boardId:z.string().uuid().optional(), campusName:label.default('Main Campus').transform(displayName),
  startDate:z.string().date().optional(), endDate:z.string().date().optional(), daily:z.boolean().default(false),
  logo:z.string().max(180000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/).optional()
}).strict();
export const schoolSchema = schoolFields.extend({revision:z.number().int().positive().optional()})
  .superRefine((s,ctx)=>{
    const error=(message:string)=>ctx.addIssue({code:'custom',message,path:['setup']});
    const sites=[s,...s.campuses||[]];
    const offered=sites.some(c=>c.classes?.length);
    if((offered||s.yearCode||s.startDate||s.endDate)&&(!s.startDate||!s.endDate||s.startDate>=s.endDate||s.startDate.startsWith('0000')))
      error('Provide an academic year with a start date before the end date.');
    if(s.daily&&!offered)error('Choose classes before enabling daily attendance.');
    for(const site of sites){
      if(!unique(site.boardIds||[])||!unique((site.classes||[]).map(c=>c.name)))error('Duplicate board or class in '+site.campusName);
      for(const group of site.classes||[]){
        const rows=group.sections||[];
        if(rows.some(r=>!r.code&&!r.name))error('Enter a section code or name for '+group.name);
        for(const values of [rows.map(r=>r.code||''),rows.map(r=>r.name||''),rows.map(r=>r.displayName||r.name||r.code||'')]){
          if(!unique(values.filter(Boolean)))error('Use distinct section codes, names and display names in '+group.name);
        }
      }
    }
  })
  .refine(s=>{
    const names=[s,...s.campuses||[]].map(c=>c.campusName.replace(/\s+/g,' ').toLowerCase());
    return new Set(names).size===names.length;
  },{path:['campuses'],message:'Give each campus a different name.'});

// Drafts can contain incomplete fields. Provisioning always uses the stricter schema above.
const partialCampus=z.object({...choices,campusName:z.string().max(120),address:z.string().max(200),
  city:z.string().max(80),state:z.string().max(80),pin:z.string().max(6)}).strict().partial();
export const draftSchema=partialCampus.extend({
  screen:z.enum(['details','branding','campuses','academics','admin','review']).optional(),
  campusCode:z.string().max(40).optional(),yearCode:z.string().max(20).optional(),
  requestId:z.string().uuid(),revision:z.number().int().nonnegative(),step:z.number().int().min(0).max(3),
  name:z.string().max(120).optional(),shortName:z.string().max(60).optional(),
  campuses:z.array(partialCampus).max(49).optional(),adminName:z.string().max(120).optional(),
  mobile:z.string().max(15).optional(),startDate:z.string().max(10).optional(),endDate:z.string().max(10).optional(),
  ...schoolFields.pick({template:true,boardId:true,daily:true,logo:true,importActivation:true}).partial().shape,
  profile:profileFields.extend({
    code:z.string().max(40),primaryColor:z.string().max(7),secondaryColor:z.string().max(7),
    accentColor:z.string().max(7),unfinishedTheme:z.string().max(32000)
  }).partial().optional()
}).strict();
export type SetupDraft=z.infer<typeof draftSchema>;
export type School = z.infer<typeof schoolSchema>;
export const activationSchema = z.object({
  invitation:z.string().regex(/^[a-f0-9]{64}$/), mobile, existing:z.boolean(),
  password:z.string().min(1).max(120)
}).strict().refine(v=>v.existing || (v.password.trim().length>=12 && Buffer.byteLength(v.password)<=72),
  {path:['password'],message:'Choose a password with at least 12 characters and at most 72 bytes.'});

export function canOnboard(actor: Pick<TenantAccessProfile,'isCompanyRole'|'disabledFeatures'|'permissions'>) {
  return actor.isCompanyRole &&
    !['INSTITUTION_ONBOARDING','INSTITUTION_MANAGEMENT','CAMPUS_MANAGEMENT','USERS_MANAGEMENT'].some(f=>actor.disabledFeatures.has(f)) && ['institution.manage','campus.manage','users.manage','onboarding.manage']
    .every(p=>actor.permissions.includes(p));
}
export function canSetDaily(actor: TenantAccessProfile) {
  return actor.permissions.includes('attendance.manage') && !actor.disabledFeatures.has('ATTENDANCE_POLICY');
}
const digest = (s:string) => createHash('sha256').update(s).digest('hex');
export async function onboard(actor:TenantAccessProfile, input:School) {
  if(input.importActivation==='SMS'&&!channels().includes('SMS'))throw new SetupConflict('SMS invitations are not configured.');
  const starter = starters.find(s=>s.code===input.template);
  const academic=[input,...input.campuses||[]].some(c=>c.classes?.length||c.boardIds?.length)||input.boardId;
  if (!starter || !canOnboard(actor) || (academic && !actor.permissions.includes('academics.manage')) ||
      (input.daily && !canSetDaily(actor))) {
    throw new SetupConflict('This setup is not available for your account.');
  }
  const invitation = randomBytes(32).toString('hex');
  const prefix = input.shortName.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,16) || 'INST';
  const code = input.profile?.code || prefix+'-'+randomBytes(5).toString('hex').toUpperCase();
  let logo: string | null = null;
  try {
    if (input.logo) {
      const name = '/uploads/institution-logos/'+randomUUID()+'.png';
      await mkdir('uploads/institution-logos',{recursive:true});
      await writeFile('.'+name,Buffer.from(input.logo.split(',')[1],'base64'),{flag:'wx'});
      logo = name;
    }
    const result = await transaction(client=>provision(client,actor,input,starter,code,logo,digest(invitation)));
    if (!result.replayed) {
      logo = null;
      return {...result, invitation};
    }
    return result;
  } finally {
    if (logo) await unlink('.'+logo).catch(()=>console.warn('onboarding_logo_cleanup_failed'));
  }
}
export async function renew(actor:TenantAccessProfile, job:string) {
  const invitation = randomBytes(32).toString('hex');
  await transaction(client=>rotate(client,actor,job,digest(invitation)));
  return invitation;
}
export function activate(input:z.infer<typeof activationSchema>) {
  return transaction(client=>claim(client,digest(input.invitation),input.mobile,input.password,input.existing,env.DEMO_INSTITUTION_CODE));
}
