import {createHash} from 'node:crypto';
import {open} from 'node:fs/promises';
import {get} from './object-store.js';
import {parseFile,privateFile} from './private-files.js';
import {mediaSignature,mediaTypes} from './offline-media.js';
import {z} from 'zod';
import {db} from '../db.js';
import {allowed as libraryAccess} from './library.js';
import {feeRights} from './manual-fees.js';
import {authorize as examAccess} from './exams.js';
import {loans} from '../repositories/library.js';
import {invoices} from '../repositories/fees.js';
import {credit} from '../repositories/fee-adjustments.js';
import {summary as feeSummary} from '../repositories/fee-reports.js';
import * as cycles from '../repositories/exams.js';
import {assignedSections} from '../repositories/offline-rosters.js';
import {currentWindow,teacherHomework,circularFeed,familyLeaves} from '../repositories/offline-data.js';
import {assignments,notices,familyRegister,publishedEvents,assignmentsForDuty,dutyCount,type OfflineRow} from '../repositories/offline-data.js';
import {approvalCounts} from '../repositories/daily-work.js';
import {eligible,offlineLayout} from './dashboard.js';
import {summary} from '../repositories/dashboard.js';
import {familyWards,options,personal,references,load,availability} from '../repositories/timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile} from './tenant-access-service.js';
import {effective,plusDays,absent,emptySchedule,outsideHours,type Schedule} from './schedule-rules.js';

const known=z.array(z.object({savedMedia:z.string().regex(/^[a-f0-9]{64}$/).optional(),id:z.string().uuid(),revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(1000);
const academicVersions=z.array(z.object({id:z.union([z.string().date(),z.literal('subjects')]),
  revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(402);
const versions=(max:number)=>z.array(z.object({
  id:z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/),revision:z.string().regex(/^[a-f0-9]{64}$/)
}).strict()).max(max).refine(rows=>new Set(rows.map(r=>r.id)).size===rows.length);
export const downloadSchema=z.object({
  institutionId:z.string().uuid(),profileId:z.string().uuid(),campusId:z.string().uuid().nullable(),
  role:z.string().min(1).max(80),ward:z.string().uuid().optional(),
  notices:known.optional(),homework:known.optional(),timetable:academicVersions.optional(),images:z.boolean().optional(),media:z.boolean().optional(),
  multiple:z.boolean().optional(),academic:z.literal(true).optional(),
  mediaTarget:z.string().uuid().optional(),
  circulars:known.optional(),leaves:versions(501).optional(),
  fees:versions(100).optional(),library:versions(100).optional(),exams:versions(100).optional(),
  attendance:versions(402).optional(),calendar:versions(1000).optional(),workspace:versions(32).optional()
}).strict().refine(x=>x.notices || x.homework || x.timetable || x.attendance || x.calendar || x.workspace || x.circulars || x.leaves || x.fees || x.exams || x.library)
  .refine(x=>!(x.fees||x.library||x.exams)||!!x.ward&&!!x.academic)
  .refine(x=>!x.mediaTarget||x.academic&&x.media&&x.images&&Boolean(x.homework)!==Boolean(x.notices))
  .refine(x=>Object.entries({notices:20,homework:20,circulars:20,timetable:8,attendance:32,calendar:40,leaves:21})
    .every(([name,limit])=>{
      const list=x[name as 'attendance']||[];
      return (x.academic||list.length<=limit)&&new Set(list.map(r=>r.id)).size===list.length;
    }));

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

export async function academicRows(token:string,a:TenantAccessProfile,student?:string,academic=false):Promise<OfflineRow[]> {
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
  const rows:OfflineRow[]=[];
  const full=academic&&plusDays(year.start,400)>=year.end;
  for(let n=0;n<(full?401:7);n++){
    const date=plusDays(full?year.start:today,n);
    if(date>year.end)break;
    const unavailable=[...leave,...plan.unavailable,...outsideHours(plan,date)];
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

// Keep legacy clients within their encrypted row size limit.
export async function authorizedMedia(token:string,school:string,path:string,limit:number){
  const authorized=await privateFile(token,school,path);
  if(!authorized)return null;
  let bytes:Buffer;
  if(authorized.ref){
    if(authorized.ref.bytes>limit)return null;
    bytes=await get(authorized.ref);
  }else{
    const file=await open(authorized.filename,'r');
    try{
      const size=(await file.stat()).size;
      if(size<12||size>limit)return null;
      bytes=Buffer.alloc(size);
      if((await file.read(bytes,0,size,0)).bytesRead!==size)return null;
    }finally{await file.close();}
  }
  if(!mediaSignature(authorized.type,bytes,limit))return null;
  return {size:bytes.length,media:'data:'+authorized.type+';base64,'+bytes.toString('base64')};
}

export async function attachmentDelta(token:string,school:string,kind:'notice'|'homework',rows:OfflineRow[],
  versions:z.infer<typeof known>,images=false,media=false,multiple=false,target?:string){
  let slots=media?4:2;
  const limit=target?8*1024*1024:media?4*1024*1024:128*1024;
  let budget=limit;
  const paths=new Map<string,string[]>();
  const types=['image/png','image/jpeg',...(media?Object.values(mediaTypes):[])];
  const safe=rows.map(({filePaths,fileVersion,...row})=>{
    if(!images||!filePaths?.length||filePaths.length>8||(filePaths.length>1&&!(multiple&&media)))return row;
    if(!filePaths.every(path=>{
      const file=path&&parseFile(school,path);
      return file&&file.id===row.id&&file.kind===kind+'-attachments'&&types.includes(file.type);
    }))return row;
    paths.set(row.id,filePaths);
    return {...row,imageRevision:createHash('sha256').update(JSON.stringify([filePaths,fileVersion,media])).digest('hex')};
  });
  const result=delta(safe,versions);
  for(const row of result.changed){
    if(target&&row.id!==target)continue;
    const files=paths.get(row.id);
    if(!files||!slots||budget<12)continue;
    if("imageRevision" in row&&versions.some(v=>v.id===row.id&&v.savedMedia&&v.savedMedia===row.imageRevision))continue;
    slots--;
    let remaining=budget;
    const urls:string[]=[];
    for(const path of files)try{
      const file=await authorizedMedia(token,school,path,remaining);
      if(!file)break;
      remaining-=file.size;
      urls.push(file.media);
    }catch{break;}
    // Never allow a partial bundle to be mistaken for a complete notice.
    if(urls.length===files.length){
      budget=remaining;
      Object.assign(row,{[media?'media':'image']:urls.length===1?urls[0]:urls});
    }else if(budget===limit){
      Object.assign(row,{mediaDeferred:true});
    }
  }
  return result;
}

const labels:Record<string,string>={students:'Active students',library:'Issued books',fees:'Open invoices',
  routes:'Assigned routes',lessons:'Lessons today',homework:'Homework due this week'};

export async function workspaceRows(a:TenantAccessProfile,campus:string,day:string,student?:string):Promise<OfflineRow[]>{
  const layout=await offlineLayout(db,a);
  if(!layout)return [];
  const rows:OfflineRow[]=[];
  const add=(id:string,title:string,body:string)=>rows.push({id,title,body,date:day,until:null});
  if(layout.actions.length)add('actions','My workspace',layout.actions.map(k=>k.replaceAll('_',' ')).join(' · '));
  for(const key of layout.widgets){
    if(!Object.hasOwn(labels,key))continue;
    const counts=await summary(db,a,campus,key,student);
    if(!counts)continue;
    let text=String(counts.count);
    for(const field of ['overdue','active','completed'])
      if(Number.isInteger(counts[field]))text+=' · '+counts[field]+' '+field;
    add(key,labels[key],text);
  }
  if(!a.roleCodes.some(r=>['PARENT','STUDENT','VENDOR'].includes(r))){
    if(layout.actions.includes('workflow_approvals')&&a.roleCode!=='ALUMNI_USER'&&a.allowedCampusIds.includes(campus)){
      const counts=await approvalCounts(db,a.tenantId,[campus],false);
      add('approvals','Staff changes awaiting review',String(counts.qCount+counts.eCount));
    }
    const duties:Record<string,[string,string,string,string]>={
      SECURITY:['visitor','VISITOR_MANAGEMENT','visitor.gate','Visitors inside at last sync'],
      TECHNICIAN:['facilities','FACILITIES','facilities.view','My open work orders'],
      STORE_MANAGER:['school_store','SCHOOL_STORE','store.manage','Out of stock items']
    };
    if(Object.hasOwn(duties,a.roleCode)){
      const [action,featureCode,permission,title]=duties[a.roleCode];
      if(eligible(a).actions.includes(action)&&a.permissions.includes(permission)&&
        (await resolveFeatureFlag({institutionId:a.tenantId,campusId:campus,featureCode})).isEnabled)
        add('duty',title,String(await dutyCount(db,a,campus)));
    }
  }
  if((['DRIVER','ATTENDANT'].includes(a.roleCode)&&a.permissions.includes('transport.view')&&layout.actions.includes('transport'))||
     (a.roleCode==='HOSTEL_WARDEN'&&layout.actions.includes('hostel'))){
    for(const item of await assignmentsForDuty(db,a,campus))
      add(item.id,a.roleCode==='HOSTEL_WARDEN'?'Assigned building':'Assigned route',item.name);
  }
  return rows;
}

export function homeworkEnabled(a:TenantAccessProfile){
  return a.permissions.some(p=>p==='homework.view'||p==='homework.manage') &&
    !a.disabledFeatures.has('HOMEWORK') && !a.disabledFeatures.has('COMMUNICATION_HOMEWORK');
}

export async function download(token:string,input:z.infer<typeof downloadSchema>){
  const result=await resolveTenantAccessFromToken({token});
  if(!result.ok)return null;
  const a=result.access;
  if((a.isCompanyRole && (!input.workspace||input.attendance||input.calendar||input.notices||input.homework||input.timetable||input.ward||input.circulars||input.leaves)) ||
      a.profileId!==input.profileId || a.tenantId!==input.institutionId ||
      (a.campusId||null)!==input.campusId || a.roleCode!==input.role)return null;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const year=input.academic&&!a.isCompanyRole?await currentWindow(db,a.tenantId,today):undefined;
  const output:Record<string,ReturnType<typeof delta<OfflineRow>>>={};
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const ward=family && input.ward?(await familyWards(a.tenantId,a)).find(w=>w.studentId===input.ward):undefined;
  if(input.ward&&!ward)return null;
  if(input.attendance||input.calendar||input.workspace||input.circulars||input.leaves||input.fees||input.library||input.exams){
    const campus=family?ward?.campusId:a.campusId||(a.allowedCampusIds.length===1?a.allowedCampusIds[0]:null);
    if(campus && (family?!a.allowedCampusIds.length||a.allowedCampusIds.includes(campus):a.allowedCampusIds.includes(campus))){
      const scoped=await resolveTenantAccessFromToken({token,targetCampusId:campus,
        attendanceScope:['ATTENDANCE_PARENT_VIEW','ATTENDANCE_LEAVES'],
        linkedStudentCampus:async p=>p.profileId===a.profileId && p.tenantId===a.tenantId && ward?.campusId===campus});
      if(!scoped.ok||scoped.access.profileId!==a.profileId||scoped.access.roleCode!==a.roleCode||
        scoped.access.tenantId!==a.tenantId)return null;
      const actor={...scoped.access,campusId:campus};
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
      const extra=await campusFeeds(actor,campus,ward,day,year,input);
      Object.assign(output,extra);
      if(ward)Object.assign(output,await familyRecords(actor,campus,ward.studentId,input,year));
      if(input.attendance&&ward&&actor.permissions.some(p=>p==='attendance.view'||p==='attendance.manage')&&
        !actor.disabledFeatures.has('ATTENDANCE_MANAGEMENT')&&!actor.disabledFeatures.has('ATTENDANCE_PARENT_VIEW'))
        output.attendance=delta(await familyRegister(db,a.tenantId,campus,ward.studentId,day,year),input.attendance);
      if(input.workspace)output.workspace=delta(await workspaceRows(actor,campus,day,ward?.studentId),input.workspace);
    }
  }
  if(input.timetable)output.timetable=delta(await academicRows(token,a,input.ward,!!year),input.timetable);
  if(input.homework && a.roleCode==='TEACHER' && homeworkEnabled(a)){
    const campus=a.campusId||(a.allowedCampusIds.length===1?a.allowedCampusIds[0]:null);
    if(campus && a.allowedCampusIds.includes(campus)){
      const scoped=await resolveTenantAccessFromToken({token,targetCampusId:campus});
      if(scoped.ok && scoped.access.profileId===a.profileId && scoped.access.roleCode==='TEACHER' &&
          scoped.access.tenantId===a.tenantId && homeworkEnabled(scoped.access)){
        const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
        const sections=(await assignedSections(db,scoped.access,day)).filter(s=>s.campusId===campus);
        output.homework=await attachmentDelta(token,a.tenantId,'homework',await teacherHomework(db,a.tenantId,campus,sections.map(s=>s.id),year,scoped.access),input.homework,input.images,input.media,input.multiple,input.mediaTarget);
      }
    }
  }
  if(input.notices && a.permissions.some(p=>p==='noticeboard.view'||p==='noticeboard.manage') && !a.disabledFeatures.has('DIGITAL_NOTICE_BOARD'))
    output.notices=await attachmentDelta(token,a.tenantId,'notice',await notices(db,a,ward?.studentId,year),input.notices,input.images,input.media,input.multiple,input.mediaTarget);
  if(input.homework && input.ward && ['PARENT','STUDENT'].includes(a.roleCode) &&
      a.permissions.includes('homework.view') && !a.disabledFeatures.has('HOMEWORK') && !a.disabledFeatures.has('COMMUNICATION_HOMEWORK')){
    if(ward && (!a.allowedCampusIds.length || a.allowedCampusIds.includes(ward.campusId))){
      const scoped=await resolveTenantAccessFromToken({token,targetCampusId:ward.campusId,
        linkedStudentCampus:async actor=>actor.profileId===a.profileId && actor.tenantId===a.tenantId});
      if(scoped.ok && scoped.access.profileId===a.profileId && scoped.access.tenantId===a.tenantId &&
        scoped.access.permissions.includes('homework.view') && !scoped.access.disabledFeatures.has('HOMEWORK') &&
        !scoped.access.disabledFeatures.has('COMMUNICATION_HOMEWORK'))
        output.homework=await attachmentDelta(token,a.tenantId,'homework',await assignments(db,a.tenantId,ward.campusId,ward.studentId,year),input.homework,input.images,input.media,input.multiple,input.mediaTarget);
    }
  }
  return output;
}

// Both callers resolve the linked student before entering the campus scope.
export async function familyRecords(a:TenantAccessProfile,campusId:string,studentId:string,
  known:Pick<z.infer<typeof downloadSchema>,'library'|'fees'|'exams'>,year:Awaited<ReturnType<typeof currentWindow>>){
  const output:Record<string,ReturnType<typeof delta<OfflineRow>>>={};
  if(!['PARENT','STUDENT'].includes(a.roleCode)||!studentId||a.campusId&&a.campusId!==campusId||
     a.allowedCampusIds.length&&!a.allowedCampusIds.includes(campusId))return output;
  const site={institutionId:a.tenantId,campusId};
  const enabled=async(permission:string,featureCode:string)=>a.permissions.includes(permission)&&
    !a.disabledFeatures.has(featureCode)&&(await resolveFeatureFlag({...site,featureCode})).isEnabled;
  if(known.library&&await enabled('library.view','LIBRARY_MANAGEMENT')){
    libraryAccess(a,false,'list');
    const rows:{id:string;title:string;due:string;issued:string}[]=await loans(db,site,'Issued','',1,{kind:'Student',borrower:studentId});
    output.library=delta(rows.slice(0,25).map(({id,title,due,issued})=>({id,title,body:'Due '+due,date:issued,until:null,due})),known.library);
  }
  if(!year)return output;
  const s={...site,yearId:year.id};
  if(known.fees&&await enabled('fees.view','FEES_MANAGEMENT')){
    feeRights(a,'list');
    const summary=await feeSummary(db,s,studentId);
    const balance=await credit(db,s,studentId);
    const rows:{id:string;plan:string;due:string;total:number;paid:number;discount:number;balance:number;
      cancelled:boolean;transferred:boolean;refunding:boolean;overdue:boolean}[]=await invoices(db,s,studentId,'',1);
    const head={id:'summary',title:'Fees',date:year.start,body:'',until:null,yearId:year.id,summary,credit:balance};
    output.fees=delta([head,...rows.slice(0,25).map(({id,plan,due,total,paid,discount,balance,cancelled,transferred,refunding,overdue})=>
      ({id,title:plan,body:'',date:due,until:null,invoice:{plan,due,total,paid,discount,balance,cancelled,transferred,refunding,overdue}}))],known.fees);
  }
  if(known.exams&&await enabled('exams.view','EXAMS_MANAGEMENT')){
    examAccess(a,'view','list');
    const person=await personal(db,s,a,studentId);
    const sections=[...person.sections].filter((id):id is string=>typeof id==='string');
    const items=await cycles.familyCycles(db,s,sections,studentId);
    const rows=[];
    for(const {id,name,term,papers:scheduled,card} of items){
      const papers=scheduled.map(({subjectName,date,start,end,component,room,teacherName,max,pass})=>
        ({subjectName,date,start,end,component,room,teacherName,max,pass}));
      rows.push({id,title:name,body:term,date:year.start,until:null,papers,
        result:card&&{total:card.total,max:card.max,grade:card.grade,status:card.status,rows:card.rows}});
    }
    output.exams=delta(rows,known.exams);
  }
  return output;
}

// Both callers have already resolved the target campus and linked child.
export async function campusFeeds(actor:TenantAccessProfile,campus:string,
  ward:{studentId:string;campusId:string;fullName:string}|undefined,day:string,
  year:Awaited<ReturnType<typeof currentWindow>>|undefined,
  input:Pick<z.infer<typeof downloadSchema>,'circulars'|'leaves'|'calendar'>){
  const output:Record<string,ReturnType<typeof delta<OfflineRow>>>={};
  const school=actor.tenantId;
  if(input.circulars&&actor.permissions.some(p=>p==='circular.view'||p==='circular.manage')&&
    !actor.disabledFeatures.has('CIRCULARS')&&!actor.disabledFeatures.has('COMMUNICATION_CIRCULAR'))
    output.circulars=delta(await circularFeed(db,actor,campus,ward?.studentId,year),input.circulars);
  if(input.leaves&&ward&&actor.permissions.some(p=>p==='attendance.view'||p==='attendance.manage')&&
    !actor.disabledFeatures.has('ATTENDANCE_MANAGEMENT')&&!actor.disabledFeatures.has('ATTENDANCE_LEAVES'))
    output.leaves=delta(await familyLeaves(db,school,ward,day,year),input.leaves);
  if(input.calendar&&actor.permissions.includes('timetable.view')&&!actor.disabledFeatures.has('TIMETABLE')&&
    (await resolveFeatureFlag({institutionId:school,campusId:campus,featureCode:'TIMETABLE'})).isEnabled)
    output.calendar=delta(await publishedEvents(db,school,campus,day,ward?.studentId,year),input.calendar);
  return output;
}
