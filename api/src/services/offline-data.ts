import {createHash} from 'node:crypto';
import {z} from 'zod';
import {db} from '../db.js';
import {assignments,notices,type OfflineRow} from '../repositories/offline-data.js';
import {familyWards,options,personal,references,load,availability} from '../repositories/timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile} from './tenant-access-service.js';
import {effective,plusDays,absent,emptySchedule,type Schedule} from './schedule-rules.js';

const known=z.array(z.object({id:z.string().uuid(),revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(20);
const academicVersions=z.array(z.object({id:z.union([z.string().date(),z.literal('subjects')]),
  revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(8);
export const downloadSchema=z.object({
  institutionId:z.string().uuid(),profileId:z.string().uuid(),campusId:z.string().uuid().nullable(),
  role:z.string().min(1).max(80),ward:z.string().uuid().optional(),
  notices:known.optional(),homework:known.optional(),timetable:academicVersions.optional()
}).strict().refine(x=>x.notices || x.homework || x.timetable);

export function delta<T extends {id:string}>(rows:T[],versions:z.infer<typeof known>){
  const prior=new Map(versions.map(v=>[v.id,v.revision]));
  const changed=[];
  for(const row of rows){
    const revision=createHash('sha256').update(JSON.stringify(row)).digest('hex');
    if(prior.get(row.id)!==revision)changed.push({...row,revision});
  }
  // The complete bounded order also removes deleted, expired and out-of-scope rows.
  return {order:rows.map(r=>r.id),changed};
}

async function academicRows(token:string,a:TenantAccessProfile,student?:string):Promise<OfflineRow[]> {
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  if((!family && a.roleCode!=='TEACHER') || family!==!!student ||
    !a.permissions.includes('timetable.view') || a.disabledFeatures.has('TIMETABLE'))return [];
  const {campuses,years}=await options(a.tenantId,a,student);
  const campus=a.campusId?campuses.find((c:{id:string})=>c.id===a.campusId):campuses.length===1?campuses[0]:null;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const year=years.find((y:{current:boolean;start:string;end:string})=>y.current && y.start<=today && y.end>=today);
  if(!campus || !year || (a.allowedCampusIds.length && !a.allowedCampusIds.includes(campus.id)))return [];
  const s={institutionId:a.tenantId,campusId:campus.id,yearId:year.id};
  if(!a.campusId){
    const check=await resolveTenantAccessFromToken({token,targetCampusId:campus.id,
      linkedStudentCampus:async actor=>family && actor.profileId===a.profileId && actor.tenantId===a.tenantId});
    if(!check.ok || check.access.profileId!==a.profileId || check.access.tenantId!==a.tenantId ||
       check.access.roleCode!==a.roleCode || !check.access.permissions.includes('timetable.view') ||
       check.access.disabledFeatures.has('TIMETABLE'))return [];
  }
  if(!(await resolveFeatureFlag({...s,featureCode:'TIMETABLE'})).isEnabled)return [];
  const who=await personal(db,s,a,student);
  if(family?!who.sections.size:who.staff.size!==1)return [];
  const refs=await references(db,s,today);
  const sections=new Map(refs.sections.map(x=>[x.id,x.name]));
  const names=new Map(refs.subjects.map(x=>[x.id,x.name]));
  const subjects=new Set<string>();
  for(const x of refs.assignments){
    if(family?!who.sections.has(x.section):!who.staff.has(x.teacher))continue;
    const name=names.get(x.subject);
    if(name && sections.has(x.section))subjects.add(sections.get(x.section)+' / '+name);
  }
  const plan:Schedule=(await load(db,s)).published??emptySchedule();
  const {leave}=await availability(db,s,false);
  const unavailable=[...leave,...plan.unavailable];
  const rows:OfflineRow[]=[];
  for(let n=0;n<7;n++){
    const date=plusDays(today,n);
    if(date>year.end)break;
    const lines=[];
    for(const slot of effective(plan,date)){
      if(slot.kind!=='Lesson' || !sections.has(slot.section) ||
        !(family?who.sections.has(slot.section):who.staff.has(slot.teacher)))continue;
      const label=sections.get(slot.section)+' / '+(names.get(slot.subject)||'Lesson');
      subjects.add(label);
      lines.push(slot.start+'-'+slot.end+' '+label+' / '+slot.room+
        (slot.substitute?' (cover)':'')+(absent(unavailable,slot,date)?' (unavailable)':''));
    }
    rows.push({id:date,title:date,body:lines.join('\n')||'No scheduled lessons',date,until:null});
  }
  if(subjects.size)rows.unshift({id:'subjects',title:'My subjects',body:[...subjects].sort().join('\n'),date:year.start,until:null});
  return rows;
}

export async function download(token:string,input:z.infer<typeof downloadSchema>){
  const result=await resolveTenantAccessFromToken({token});
  if(!result.ok)return null;
  const a=result.access;
  if(a.isCompanyRole || a.profileId!==input.profileId || a.tenantId!==input.institutionId ||
      (a.campusId||null)!==input.campusId || a.roleCode!==input.role)return null;
  const output:Record<string,ReturnType<typeof delta<OfflineRow>>>={};
  if(input.timetable)output.timetable=delta(await academicRows(token,a,input.ward),input.timetable);
  if(input.notices && a.permissions.includes('noticeboard.view') && !a.disabledFeatures.has('DIGITAL_NOTICE_BOARD'))
    output.notices=delta(await notices(db,a),input.notices);
  if(input.homework && input.ward && ['PARENT','STUDENT'].includes(a.roleCode) &&
      a.permissions.includes('homework.view') && !a.disabledFeatures.has('HOMEWORK') && !a.disabledFeatures.has('COMMUNICATION_HOMEWORK')){
    const ward=(await familyWards(a.tenantId,a)).find(w=>w.studentId===input.ward);
    if(ward && (!a.allowedCampusIds.length || a.allowedCampusIds.includes(ward.campusId))){
      const scoped=await resolveTenantAccessFromToken({token,targetCampusId:ward.campusId,
        linkedStudentCampus:async actor=>actor.profileId===a.profileId && actor.tenantId===a.tenantId});
      if(scoped.ok && scoped.access.profileId===a.profileId && scoped.access.tenantId===a.tenantId &&
        scoped.access.permissions.includes('homework.view') && !scoped.access.disabledFeatures.has('HOMEWORK') &&
        !scoped.access.disabledFeatures.has('COMMUNICATION_HOMEWORK'))
        output.homework=delta(await assignments(db,a.tenantId,ward.campusId,ward.studentId),input.homework);
    }
  }
  return output;
}
