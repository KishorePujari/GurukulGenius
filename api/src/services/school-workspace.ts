import {z} from 'zod';
import {db} from '../db.js';
import {getAuthContext} from './auth-service.js';
import {resolveProfileAccess} from './tenant-access-service.js';
import {delta,homeworkEnabled} from './offline-data.js';
import {assignedSections,rosterRows} from '../repositories/offline-rosters.js';
import {assignments,auditSchoolDownload,familyRegister,teacherHomework,verifyWorkspaceDevice,type OfflineRow} from '../repositories/offline-data.js';
import {familyWards} from '../repositories/timetable.js';

const key=z.string().uuid();
const versions=z.array(z.object({id:z.string().max(48),revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(100);
export const schoolRequest=z.object({
  institutionId:key,profileId:key,
  known:z.array(z.object({id:key,homework:versions,attendance:versions}).strict()).max(12)
}).strict();

export async function schoolWorkspace(token:string,input:z.infer<typeof schoolRequest>){
  const context=await getAuthContext({token});
  if(!context.ok||context.requiresPasswordChange||!context.activeProfile)return null;
  const profile=context.profiles.find(p=>p.profileId===input.profileId&&p.tenantId===input.institutionId);
  if(!profile||!['TEACHER','PARENT','STUDENT'].includes(profile.roleCode))return null;
  const identity={accountId:context.accountId,activeProfile:profile};
  const base=await resolveProfileAccess({},identity);
  if(!base.ok||base.access.isCompanyRole)return null;
  const a=base.access,teacher=a.roleCode==='TEACHER',school=a.tenantId;
  const verified=await verifyWorkspaceDevice(db,token,context.accountId,school,a.profileId);
  if(verified!==true&&verified!==null)return null;
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const wards=teacher?[]:await familyWards(school,a);
  const groups=teacher?a.allowedCampusIds.filter(id=>!a.campusId||a.campusId===id)
    .map(campusId=>({campusId,studentId:'',fullName:profile.campusName||profile.tenantName})):wards;
  const output=[];
  for(const group of groups){
    const {campusId,studentId}=group;
    if(a.allowedCampusIds.length&&!a.allowedCampusIds.includes(campusId))continue;
    const scoped=await resolveProfileAccess({targetCampusId:campusId,
      linkedStudentCampus:async()=>!teacher&&!!studentId,
      attendanceScope:[teacher?'ATTENDANCE_TAKE':'ATTENDANCE_PARENT_VIEW']},identity);
    if(!scoped.ok||scoped.access.isCompanyRole)continue;
    const actor=scoped.access;
    const homework=homeworkEnabled(actor);
    const attendance=!actor.disabledFeatures.has('ATTENDANCE_MANAGEMENT') &&
      !actor.disabledFeatures.has(teacher?'ATTENDANCE_TAKE':'ATTENDANCE_PARENT_VIEW') &&
      (actor.permissions.includes('attendance.manage')||(!teacher&&actor.permissions.includes('attendance.view')));
    if(!homework&&!attendance)continue;
    const id=studentId||campusId;
    const prior=input.known.find(v=>v.id===id);
    const sections=teacher?(await assignedSections(db,actor,day)).filter(s=>s.campusId===campusId):[];
    const ids=sections.map(s=>s.id);
    let work:OfflineRow[]=[],register:OfflineRow[]=[];
    if(homework){
      work=teacher?await teacherHomework(db,school,campusId,ids):
        (await assignments(db,school,campusId,studentId)).map(({id,title,body,date,until})=>({id,title,body,date,until}));
    }
    if(attendance&&!teacher)register=await familyRegister(db,school,campusId,studentId,day);
    if(attendance&&teacher&&ids.length){
      const {students,taken}=await rosterRows(db,{...actor,allowedCampusIds:[campusId]},ids,day);
      register=sections.map(s=>{
        const periods=taken.filter(x=>x.section===s.id).map(x=>x.period);
        const names=students.filter(x=>x.section===s.id).map(x=>[x.roll,x.name].filter(Boolean).join(' '));
        return {id:s.id,title:s.label,date:day,until:null,
          body:[periods.length?'Recorded periods: '+periods.join(', '):'No periods recorded',...names].join('\n')};
      });
    }
    output.push({id,campusId,label:group.fullName,
      homework:homework?delta(work,prior?.homework||[]):null,
      attendance:attendance?delta(register,prior?.attendance||[]):null});
  }
  if(output.some(g=>g.attendance?.changed.length||g.homework?.changed.length))
    await auditSchoolDownload(db,a,output.length);
  const offlineDays=verified?Math.min(context.activeProfile.offlineAccessDays,profile.offlineAccessDays,7):undefined;
  return {profileId:a.profileId,institutionId:school,role:a.roleCode,campusId:a.campusId??null,day,groups:output,offlineDays};
}
