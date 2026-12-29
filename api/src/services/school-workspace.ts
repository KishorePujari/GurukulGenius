import {z} from 'zod';
import {db} from '../db.js';
import {getAuthContext} from './auth-service.js';
import {resolveProfileAccess,resolveTenantAccessFromToken,runSchoolOperation,type TenantAccessProfile} from './tenant-access-service.js';
import {delta,homeworkEnabled,workspaceRows} from './offline-data.js';
import {upload,workflowBatch} from './offline-workflows.js';
import {upsertAttendanceSession} from './attendance-service.js';
import {assignedSections,rosterRows} from '../repositories/offline-rosters.js';
import {assignments,auditSchoolDownload,familyRegister,teacherHomework,verifyWorkspaceDevice,type OfflineRow} from '../repositories/offline-data.js';
import {familyWards} from '../repositories/timetable.js';

const key=z.string().uuid();
const versions=z.array(z.object({id:z.string().max(48),revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(100);
export const schoolRequest=z.object({
  institutionId:key,profileId:key,
  known:z.array(z.object({id:key,homework:versions,attendance:versions,dashboard:versions.optional()}).strict()).max(12)
}).strict();

function actions(a:TenantAccessProfile){
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const has=(permission:string)=>a.permissions.includes(permission);
  const enabled=(...codes:string[])=>codes.every(code=>!a.disabledFeatures.has(code));
  const result:string[]=[];
  if(family&&(has('attendance.view')||has('attendance.manage'))&&enabled('ATTENDANCE_MANAGEMENT','ATTENDANCE_LEAVES'))result.push('leave');
  if(a.roleCode==='TEACHER'&&has('attendance.manage')&&enabled('ATTENDANCE_MANAGEMENT','ATTENDANCE_TAKE'))result.push('register');
  if(!family&&a.campusId&&has('staff.leave.self')&&enabled('STAFF_MANAGEMENT','LEAVE_POLICY_MANAGEMENT'))result.push('employeeLeave');
  if(has('support.ticket.view')&&has('support.create')&&enabled('SUPPORT_TICKETING'))result.push('ticket');
  return result;
}

const register=z.object({op:z.literal('register'),requestId:key,campusId:key,recorded:z.number().int(),
  campusCourseSectionId:key,attendanceDate:z.string().regex(/^\d{4}-\d\d-\d\d$/),periodNo:z.number().int().min(1).max(20),
  entries:z.array(z.object({studentId:key,status:z.enum(['PRESENT','ABSENT','LATE','LEAVE','HALF_DAY'])}).strict()).min(1).max(500)
}).strict();
export const schoolSubmission=z.object({token:z.string().min(10),requestId:key,institutionId:key,profileId:key,
  workspace:z.object({institutionId:key,profileId:key,campusId:key,role:z.string().min(1).max(80),studentId:key.optional()}).strict(),
  items:z.array(z.unknown()).length(1)}).strict();
export async function submitSchoolWork(input:z.infer<typeof schoolSubmission>){
  const {workspace:w,token,requestId,items}=input;
  const denied={status:403,ok:false,error:'Workspace unavailable'};
  const owner={institutionId:input.institutionId,profileId:input.profileId};
  return await runSchoolOperation(token,owner,w,async()=>{
    const result=await resolveTenantAccessFromToken({token,targetInstitutionId:w.institutionId,targetCampusId:w.campusId,
      attendanceScope:['ATTENDANCE_TAKE','ATTENDANCE_LEAVES']});
    if(!result.ok||result.access.isCompanyRole)return denied;
    const a=result.access,allowed=actions(a);
    if(['PARENT','STUDENT'].includes(w.role)){
      if(!w.studentId||!(await familyWards(w.institutionId,a)).some(x=>x.studentId===w.studentId&&x.campusId===w.campusId))return denied;
    }else if(w.studentId||!a.allowedCampusIds.includes(w.campusId))return denied;
    const mark=register.safeParse(items[0]);
    if(mark.success){
      const {op,recorded,...data}=mark.data;
      if(!allowed.includes(op)||data.campusId!==w.campusId||data.requestId!==requestId||
        recorded>Date.now()+60000||recorded<Date.now()-28800000)return denied;
      const saved=await upsertAttendanceSession({...data,token,institutionId:w.institutionId,profileId:w.profileId,
        offlineClass:true,expectedVersion:'0'});
      return {status:saved.ok?200:409,ok:saved.ok};
    }
    const batch=workflowBatch.safeParse({token,requestId,institutionId:w.institutionId,profileId:w.profileId,role:w.role,items});
    if(!batch.success)return {status:400,ok:false};
    const item=batch.data.items[0];
    if(!['ticket','leave','employeeLeave'].includes(item.op)||!allowed.includes(item.op)||
        item.requestId!==requestId||item.campusId!==w.campusId||('studentId' in item?item.studentId:undefined)!==w.studentId)return denied;
    return upload(batch.data);
  })??denied;
}

export async function schoolWorkspace(token:string,input:z.infer<typeof schoolRequest>){
  const context=await getAuthContext({token});
  if(!context.ok||context.requiresPasswordChange||!context.activeProfile)return null;
  const profile=context.profiles.find(p=>p.profileId===input.profileId&&p.tenantId===input.institutionId);
  if(!profile||context.activeProfile.roleCode.startsWith('COMPANY_'))return null;
  const identity={accountId:context.accountId,activeProfile:profile};
  const base=await resolveProfileAccess({},identity);
  if(!base.ok||base.access.isCompanyRole)return null;
  const a=base.access,teacher=a.roleCode==='TEACHER',school=a.tenantId;
  const verified=await verifyWorkspaceDevice(db,token,context.accountId,school,a.profileId);
  if(verified!==true&&verified!==null)return null;
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  if(!family&&!teacher&&!verified)return null;
  const wards=family?await familyWards(school,a):[];
  const groups=!family?a.allowedCampusIds.filter(id=>!a.campusId||a.campusId===id)
    .map(campusId=>({campusId,studentId:'',fullName:profile.campusName||profile.tenantName})):wards;
  const output=[];
  for(const group of groups){
    const {campusId,studentId}=group;
    if(a.allowedCampusIds.length&&!a.allowedCampusIds.includes(campusId))continue;
    const scoped=await resolveProfileAccess({targetCampusId:campusId,
      linkedStudentCampus:async()=>!teacher&&!!studentId,
      attendanceScope:[teacher?'ATTENDANCE_TAKE':'ATTENDANCE_PARENT_VIEW','ATTENDANCE_LEAVES']},identity);
    if(!scoped.ok||scoped.access.isCompanyRole)continue;
    const actor=scoped.access;
    const homework=(teacher||family)&&homeworkEnabled(actor);
    const attendance=(teacher||family)&&!actor.disabledFeatures.has('ATTENDANCE_MANAGEMENT') &&
      !actor.disabledFeatures.has(teacher?'ATTENDANCE_TAKE':'ATTENDANCE_PARENT_VIEW') &&
      (actor.permissions.includes('attendance.manage')||(!teacher&&actor.permissions.includes('attendance.view')));
    if(!verified&&!homework&&!attendance)continue;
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
        return {id:s.id,title:s.label,date:day,until:null,...(verified?{periods,
          members:students.filter(x=>x.section===s.id).map(({id,name,roll,leave})=>({id,name,roll,leave}))}:{}),
          body:[periods.length?'Recorded periods: '+periods.join(', '):'No periods recorded',...names].join('\n')};
      });
    }
    output.push({id,campusId,label:group.fullName,
      actions:verified?actions(actor):[],
      dashboard:verified?delta(await workspaceRows({...actor,campusId},campusId,day,studentId||undefined),prior?.dashboard||[]):null,
      homework:homework?delta(work,prior?.homework||[]):null,
      attendance:attendance?delta(register,prior?.attendance||[]):null});
  }
  if(output.some(g=>g.attendance?.changed.length||g.homework?.changed.length||g.dashboard?.changed.length))
    await auditSchoolDownload(db,a,output.length);
  const offlineDays=verified?Math.min(context.activeProfile.offlineAccessDays,profile.offlineAccessDays,7):undefined;
  return {profileId:a.profileId,institutionId:school,role:a.roleCode,campusId:a.campusId??null,day,groups:output,offlineDays};
}
