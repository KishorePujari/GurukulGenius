import {realpath,stat} from 'node:fs/promises';
import {lookup} from '../repositories/storage.js';
import path from 'node:path';
import {mediaTypes} from './offline-media.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';
import {familyWards} from '../repositories/timetable.js';
import {resolveOwnStaffId} from './hr-staff-service.js';
import {fileOwner,visibleNotice,homeworkMember,assigned,auditFile} from '../repositories/private-files.js';
import {leadership as homeworkApprover} from '../repositories/homework.js';

const uuid='[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
const names:Record<string,RegExp>={
  'student-photos':new RegExp('^('+uuid+')$'),
  'staff-photos':new RegExp('^('+uuid+')(?:-('+uuid+'))?$'),
  'staff-documents':new RegExp('^('+uuid+')-[0-9]+$'),
  'attendance-leave-docs':new RegExp('^('+uuid+')-('+uuid+')-[0-9]+$'),
  'homework-answers':new RegExp('^('+uuid+')-'+uuid+'$'),
  'homework-attachments':new RegExp('^('+uuid+')-[0-9]+$'),
  'circular-attachments':new RegExp('^('+uuid+')-'+uuid+'$'),
  'notice-attachments':new RegExp('^('+uuid+')-[0-9]+$')
};
const images:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'};
export function parseFile(school:string,url:string) {
  const match=/^\/uploads\/([a-z-]+)\/([a-f0-9-]+)\.(png|jpg|jpeg|gif|webp|heic|pdf|mp3|mp4|bin|docx?|xlsx?|txt)$/.exec(url);
  if (!match) return null;
  const [,kind,stem,ext]=match;
  if (!Object.hasOwn(names,kind)) return null;
  const parts=names[kind].exec(stem);
  if (!parts || (parts[2] && parts[1]!==school)) return null;
  const id=parts[2] ? (kind==='staff-photos'?'':parts[2]) : parts[1];
  const lesson=kind==='notice-attachments'||kind==='homework-attachments'||kind==='circular-attachments';
  if(!lesson && ['mp3','mp4'].includes(ext))return null;
  return {kind,id,type:images[ext] || (lesson&&mediaTypes[ext]) || 'application/octet-stream'};
}

export async function permitted(actor:TenantAccessProfile,school:string,file:NonNullable<ReturnType<typeof parseFile>>,
  row:Record<string,string>,wards:string[],ownStaffId:string|null=null) {
  const has=(...permissions:string[])=>permissions.some(p=>actor.permissions.includes(p));
  const family=['PARENT','STUDENT'].includes(actor.roleCode);
  switch(file.kind) {
    case 'staff-photos':
    case 'staff-documents':
      return !family && ((!!ownStaffId && ownStaffId===row.staff_id) || has('hr.manage') || (file.kind==='staff-photos' && has('hr.view')));
    case 'student-photos':
      if (family) return wards.includes(row.student_id) && has('students.view','attendance.view');
      return has('students.view','students.manage') || (has('attendance.manage') && assigned(school,ownStaffId,row.student_id,null));
    case 'attendance-leave-docs':
      if (family) return wards.includes(row.student_id) && has('attendance.view','attendance.manage');
      return has('attendance.manage') || (has('attendance.view') && !!row.section_id && assigned(school,ownStaffId,row.student_id,row.section_id));
    case 'circular-attachments':
      return has('circular.view','circular.manage') && (await import('./circulars-service.js')).permitsCircular(actor,school,file.id,'detail');
    case 'notice-attachments':
      return has('noticeboard.view','noticeboard.manage') && visibleNotice(actor,school,file.id);
    case 'homework-answers':
      if(!actor.allowedCampusIds.includes(row.campus_id)||!['PUBLISHED','CLOSED'].includes(row.status))return false;
      if(family)return has('homework.view','homework.manage')&&wards.includes(row.student_id)&&homeworkMember(school,file.id,[row.student_id]);
      return has('homework.manage')&&(actor.roleCode!=='TEACHER'||actor.profileId===row.assigned_by_profile_id);
    case 'homework-attachments':
      if (!has('homework.view','homework.manage')) return false;
      if (!row.campus_id || !actor.allowedCampusIds.includes(row.campus_id)) return false;
      if (!family && has('homework.manage')) return row.status!=='DRAFT' || row.assigned_by_profile_id===actor.profileId ||
        (row.pending_approval==='true' && homeworkApprover(actor));
      return ['PUBLISHED','CLOSED'].includes(row.status) && (!family || homeworkMember(school,file.id,wards));
    default: return false;
  }
}

export async function privateFile(token:string,school:string,url:string) {
  const file=parseFile(school,url);
  if (!file) return null;
  const base=await resolveTenantAccessFromToken({token,targetInstitutionId:school});
  if (!base.ok) return null;
  const row=await fileOwner(file.kind,school,file.id,url);
  if (!row) return null;
  const wards=await familyWards(school,base.access);
  const scoped=await resolveTenantAccessFromToken({token,targetInstitutionId:school,targetCampusId:row.campus_id,
    linkedStudentCampus:async (actor,id)=>actor.profileId===base.access.profileId && wards.some(w=>w.campusId===id),
    hrScope:file.kind.startsWith('staff-')?['STAFF_MANAGEMENT']:undefined,
    attendanceScope:file.kind==='attendance-leave-docs'?['ATTENDANCE_LEAVES']:undefined});
  const allowed=scoped.ok && scoped.access.profileId===base.access.profileId &&
    await permitted(scoped.access,school,file,row,wards.map(w=>w.studentId),
      (row.staff_id || row.student_id) && !['PARENT','STUDENT'].includes(scoped.access.roleCode)
        ? await resolveOwnStaffId({access:scoped.access,institutionId:school}) : null);
  await auditFile(base.access,school,file.kind,allowed);
  if (!allowed) return null;
  const ref=await lookup(school,url);
  if(ref)return {ref,type:ref.mime};
  const filename=path.resolve('uploads',file.kind,path.basename(url));
  if (await realpath(filename)!==filename) return null;
  const info=await stat(filename);
  if (!info.isFile() || info.size>12*1024*1024) return null;
  return {filename,type:file.type};
}
