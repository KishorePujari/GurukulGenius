import {z} from 'zod';
import {db} from '../db.js';
import {getAuthContext} from './auth-service.js';
import {communicationActions} from './feature-policy.js';
import {canDraft,storeDraft} from './private-drafts.js';
import {draftVersions} from '../repositories/private-drafts.js';
import {alertPage} from '../repositories/alerts.js';
import {resolveProfileAccess,resolveTenantAccessFromToken,runSchoolOperation,type TenantAccessProfile} from './tenant-access-service.js';
import {currentWindow} from '../repositories/offline-data.js';
import {familyRecords,academicRows,attachmentDelta,authorizedMedia,campusFeeds,delta,homeworkEnabled,workspaceRows} from './offline-data.js';
import {parseFile} from './private-files.js';
import {workspace as landing,layout} from './dashboard.js';
import {Confirmed,workflowTransaction} from '../repositories/offline-workflows.js';
import {editor} from '../repositories/homework.js';
import {family as messaging} from './family.js';
import {AccessDenied} from './timetable.js';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import {createHash} from 'node:crypto';
import {upload,workflowBatch,revision} from './offline-workflows.js';
import {listHomeworkLookups} from './homework-service.js';
import {getOwnLeaveSummary} from './hr-staff-service.js';
import {buildOfflineRoster,upsertAttendanceSession,getAttendanceCompliance} from './attendance-service.js';
import {assignedSections,rosterRows} from '../repositories/offline-rosters.js';
import {assignments,auditSchoolDownload,familyRegister,teacherHomework,verifyWorkspaceDevice,type OfflineRow} from '../repositories/offline-data.js';
import {familyWards,options} from '../repositories/timetable.js';
import {notices,teacherAnswerPath} from '../repositories/offline-data.js';

const key=z.string().uuid();
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const versions=z.array(z.object({id:z.string().max(64),revision:digest,savedMedia:digest.optional()}).strict()).max(100);
export const schoolRequest=z.object({
  institutionId:key,profileId:key,
  extended:z.literal(true).optional(),
  interactive:z.literal(true).optional(),familyRecords:z.literal(true).optional(),
  mediaTarget:z.object({name:z.enum(['homework','notices']),id:key,campusId:key,groupId:key}).strict().optional(),
  answer:z.object({campusId:key,homeworkId:key,studentId:key,submissionId:key,
    version:z.string().min(1).max(80),revision:z.number().int().positive()}).strict().optional(),
  history:z.object({campusId:key,studentId:key.optional(),room:z.string().min(1).max(150),
    before:z.string().regex(/^[1-9]\d{0,17}$/).optional(),
    fileId:z.string().regex(/^[1-9]\d{0,17}$/).optional()}).strict().optional(),
  known:z.array(z.object({id:key,campusId:key.optional(),homework:versions,attendance:versions,dashboard:versions.optional(),
    fees:versions.optional(),library:versions.optional(),exams:versions.optional(),notices:versions.optional(),calendar:versions.optional(),circulars:versions.optional(),alerts:versions.optional(),
    chats:versions.optional(),chatFiles:versions.optional(),landing:versions.optional(),context:versions.optional(),classes:versions.optional(),
    timetable:versions.optional(),leaves:versions.optional()}).strict()).max(12)
}).strict();

function actions(a:TenantAccessProfile){
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const has=(permission:string)=>a.permissions.includes(permission);
  const enabled=(...codes:string[])=>codes.every(code=>!a.disabledFeatures.has(code));
  const result:string[]=[];
  if(!family&&(canDraft(a,'homework')||canDraft(a,'message')))result.push('privateDraft');
  if(communicationActions(a.permissions,a.disabledFeatures).inbox)result.push('alertRead');
  if(family&&homeworkEnabled(a))result.push('homework');
  if((has('dashboard.view')||has('dashboard.manage'))&&enabled('DASHBOARD'))result.push('dashboardLayout');
  if(a.roleCode==='TEACHER'&&has('homework.manage')&&homeworkEnabled(a))result.push('publishWork','homework');
  if(['TEACHER','PARENT'].includes(a.roleCode)&&has('communication.family')&&enabled('COMMUNICATION_DIRECT_MESSAGE','COMMUNICATION_CENTER','NOTIFICATIONS_CENTER'))result.push('chat','chatRead');
  if((has('circular.view')||has('circular.manage'))&&enabled('CIRCULARS','COMMUNICATION_CIRCULAR'))result.push('circular');
  if(has('noticeboard.view')&&enabled('DIGITAL_NOTICE_BOARD'))result.push('notice');
  if(family&&(has('attendance.view')||has('attendance.manage'))&&enabled('ATTENDANCE_MANAGEMENT','ATTENDANCE_LEAVES'))result.push('leave');
  if(a.roleCode==='TEACHER'&&has('attendance.manage')&&enabled('ATTENDANCE_MANAGEMENT','ATTENDANCE_TAKE'))result.push('register');
  if(!family&&a.campusId&&has('staff.leave.self')&&enabled('STAFF_MANAGEMENT','LEAVE_POLICY_MANAGEMENT'))result.push('employeeLeave');
  if(has('support.ticket.view')&&has('support.create')&&enabled('SUPPORT_TICKETING'))result.push('ticket');
  return result;
}

const draftChange=z.object({op:z.literal('privateDraft'),requestId:key,campusId:key,recorded:z.number().int(),
  kind:z.enum(['homework','message']),action:z.enum(['save','clear']),expected:key.nullable(),
  revision:key.optional(),fields:z.record(z.string().max(120),z.string().max(24000)).optional()
}).strict().refine(d=>d.action==='clear'?!!d.expected&&!d.fields&&!d.revision:
  !!d.revision&&d.revision!==d.expected&&!!d.fields&&JSON.stringify(d.fields).length<=50000);
const personal=z.object({op:z.literal('dashboardLayout'),requestId:key,campusId:key,studentId:key.optional(),
  recorded:z.number().int(),revision:z.string().max(36),layout:layout.nullable()}).strict();
const register=z.object({op:z.literal('register'),requestId:key,campusId:key,recorded:z.number().int(),
  campusCourseSectionId:key,attendanceDate:z.string().regex(/^\d{4}-\d\d-\d\d$/),periodNo:z.number().int().min(1).max(20),
  entries:z.array(z.object({studentId:key,status:z.enum(['PRESENT','ABSENT','LATE','LEAVE','HALF_DAY']),
    remarks:z.string().max(500).optional(),inTime:z.string().time().or(z.string().regex(/^\d\d:\d\d$/)).optional(),
    outTime:z.string().time().or(z.string().regex(/^\d\d:\d\d$/)).optional()}).strict()).min(1).max(500)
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
      linkedStudentCampus:async(p,id)=>!!w.studentId&&p.profileId===w.profileId&&
        (await familyWards(w.institutionId,p)).some(x=>x.studentId===w.studentId&&x.campusId===id),
      attendanceScope:['ATTENDANCE_TAKE','ATTENDANCE_LEAVES']});
    if(!result.ok||result.access.isCompanyRole)return denied;
    const a=result.access,allowed=actions(a);
    if(['PARENT','STUDENT'].includes(w.role)){
      if(!w.studentId||!(await familyWards(w.institutionId,a)).some(x=>x.studentId===w.studentId&&x.campusId===w.campusId))return denied;
    }else if(w.studentId||!a.allowedCampusIds.includes(w.campusId))return denied;
    const edit=z.union([personal,draftChange]).safeParse(items[0]);
    if(edit.success){
      const item=edit.data;
      if(!allowed.includes(item.op)||item.requestId!==requestId||item.campusId!==w.campusId||
         ('studentId' in item?item.studentId:undefined)!==w.studentId||item.recorded>Date.now()+60000||item.recorded<Date.now()-28800000)return denied;
      if(item.op==='privateDraft'&&(!canDraft(a,item.kind)||w.studentId))return denied;
      const actor={...a,campusId:w.campusId,allowedCampusIds:[w.campusId]};
      try{
        const digest=item.op==='privateDraft'?revision({item,role:w.role}):revision(item);
        await workflowTransaction({...w,operation:item.op,recorded:item.recorded,requestId,digest},actor,async c=>{
          if(item.op==='privateDraft'){
            const saved=await storeDraft(c,{...item,institutionId:w.institutionId,profileId:w.profileId},actor);
            if(!saved.ok)throw new SetupConflict('Draft changed');
          }else await landing(c,actor,'personal',{institutionId:w.institutionId,profileId:w.profileId,campusId:w.campusId,
            studentId:w.studentId,layout:item.layout,revision:item.revision});
        });
      }catch(error){
        if(error instanceof SetupConflict)return {status:409,ok:false};
        if(error instanceof AccessDenied)return denied;
        if(!(error instanceof Confirmed))throw error;
      }
      return {status:200,ok:true};
    }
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
    if(!allowed.includes(item.op)||item.requestId!==requestId||item.campusId!==w.campusId)return denied;
    if(item.op==='chat'||item.op==='chatRead'){
      if(item.op==='chat'&&item.clientId!==requestId)return denied;
    }else if(item.op==='homework'&&w.role==='TEACHER'){
      if(item.change.action!=='review'||w.studentId)return denied;
    }else if(('studentId' in item?item.studentId:undefined)!==w.studentId)return denied;
    if(item.op==='publishWork'){
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
      const sections=await assignedSections(db,a,day);
      const targets=[item.assignment.sectionId,...item.assignment.sections||[]];
      if(!targets.every(id=>sections.some(s=>s.id===id&&s.campusId===w.campusId&&
        s.courseId===item.assignment.courseId&&s.yearId===item.assignment.academicYearId)))return denied;
    }
    return upload(batch.data,w);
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
  const extended=verified&&input.extended;
  const year=extended&&input.interactive&&family&&input.familyRecords&&!input.history&&!input.answer?
    await currentWindow(db,school,day):undefined;
  if(input.answer){
    const answer=input.answer,{campusId}=answer;
    if(!extended||!input.interactive||input.history||!teacher||!a.allowedCampusIds.includes(campusId))return null;
    const owner={profileId:context.activeProfile.profileId,institutionId:context.activeProfile.tenantId};
    const target={profileId:a.profileId,institutionId:school,campusId,role:a.roleCode};
    return runSchoolOperation(token,owner,target,async()=>{
      const scoped=await resolveTenantAccessFromToken({token,targetInstitutionId:school,targetCampusId:campusId});
      if(!scoped.ok||!actions(scoped.access).includes('publishWork'))return null;
      const path=await teacherAnswerPath(db,scoped.access,answer);
      if(!path)return null;
      const parsed=parseFile(school,path);
      if(parsed?.kind!=='homework-answers'||parsed.id!==answer.homeworkId)return null;
      const file=await authorizedMedia(token,school,path,8*1024*1024);
      return file?{...target,answer,media:file.media}:null;
    });
  }
  const sites=extended&&!family?(await options(school,a)).campuses:[];
  const groups=!family?a.allowedCampusIds.filter(id=>!a.campusId||a.campusId===id)
    .map(campusId=>({campusId,studentId:'',fullName:sites.find((s:{id:string})=>s.id===campusId)?.name||profile.campusName||profile.tenantName})):wards;
  const output=[];
  if(input.history&&(!extended||!input.interactive))return null;
  for(const group of groups){
    const {campusId,studentId}=group;
    if(input.history&&(input.history.campusId!==campusId||input.history.studentId!==(studentId||undefined)))continue;
    if(a.campusId&&a.campusId!==campusId||a.allowedCampusIds.length&&!a.allowedCampusIds.includes(campusId))continue;
    const scoped=await resolveProfileAccess({targetCampusId:campusId,
      linkedStudentCampus:async()=>!teacher&&!!studentId,
      attendanceScope:[teacher?'ATTENDANCE_TAKE':'ATTENDANCE_PARENT_VIEW','ATTENDANCE_LEAVES']},identity);
    if(!scoped.ok||scoped.access.isCompanyRole)continue;
    const actor={...scoped.access,campusId};
    if(input.history){
      const {room,before,fileId}=input.history;
      if(!actions(actor).includes('chat'))return null;
      const owner={profileId:context.activeProfile.profileId,institutionId:context.activeProfile.tenantId};
      try{
        return await runSchoolOperation(token,owner,{profileId:a.profileId,institutionId:school,campusId,role:a.roleCode},async()=>{
          if(fileId){
            const result=await messaging(token,'file',{institutionId:school,campusId,room,id:fileId},studentId||undefined);
            if(!('file' in result))return null;
            return {profileId:a.profileId,institutionId:school,campusId,role:a.roleCode,groupId:studentId||campusId,
              room,fileId,file:result.file};
          }
          const page=await messaging(token,'history',{institutionId:school,campusId,room,before},studentId||undefined);
          if(!('messages' in page))return null;
          return {profileId:a.profileId,institutionId:school,campusId,role:a.roleCode,groupId:group.studentId||campusId,
            room,messages:page.messages};
        });
      }catch(error){
        if(error instanceof AccessDenied||error instanceof SetupConflict)return null;
        throw error;
      }
    }
    const homework=(teacher||family)&&homeworkEnabled(actor);
    const attendance=(teacher||family)&&!actor.disabledFeatures.has('ATTENDANCE_MANAGEMENT') &&
      !actor.disabledFeatures.has(teacher?'ATTENDANCE_TAKE':'ATTENDANCE_PARENT_VIEW') &&
      (actor.permissions.includes('attendance.manage')||(!teacher&&actor.permissions.includes('attendance.view')));
    if(!verified&&!homework&&!attendance)continue;
    const id=studentId||campusId;
    const prior=input.known.find(v=>v.id===id&&(!extended||v.campusId===campusId));
    const sections=teacher?(await assignedSections(db,actor,day)).filter(s=>s.campusId===campusId):[];
    const ids=sections.map(s=>s.id);
    let work:OfflineRow[]=[],register:OfflineRow[]=[];
    if(homework){
      work=teacher?await teacherHomework(db,school,campusId,ids,undefined,extended&&input.interactive?actor:undefined):await assignments(db,school,campusId,studentId);
      if(!extended||!input.interactive)work=work.map(({id,title,body,date,until,undated})=>({id,title,body,date,until,undated}));
    }
    if(attendance&&!teacher)register=await familyRegister(db,school,campusId,studentId,day);
    if(attendance&&teacher&&ids.length){
      const {students,taken}=await rosterRows(db,{...actor,allowedCampusIds:[campusId]},ids,day);
      const roster=extended&&input.interactive?await buildOfflineRoster({...actor,allowedCampusIds:[campusId]},day,campusId,sections,students,taken):null;
      register=sections.map(s=>{
        const settings=roster&&'classes' in roster?roster.classes?.find(c=>c.id===s.id):undefined;
        const {students:unused,...policy}=settings||{students:[]};
        const periods=taken.filter(x=>x.section===s.id).map(x=>x.period);
        const names=students.filter(x=>x.section===s.id).map(x=>[x.roll,x.name].filter(Boolean).join(' '));
        return {id:s.id,title:s.label,date:day,until:null,...(verified?{periods,...(settings?{policy}:{}),
          members:students.filter(x=>x.section===s.id).map(({id,name,roll,leave})=>({id,name,roll,leave}))}:{}),
          body:[periods.length?'Recorded periods: '+periods.join(', '):'No periods recorded',...names].join('\n')};
      });
    }
    const feeds:Record<string,ReturnType<typeof delta<OfflineRow>>>={};
    const allowed=verified?actions(actor):[];
    const interactive=extended&&input.interactive;
    let homeworkFeed=homework?delta(work.map(({filePaths,fileVersion,...safe})=>safe),prior?.homework||[]):null;
    if(extended){
      Object.assign(feeds,await campusFeeds(actor,campusId,family?group:undefined,day,undefined,{
        leaves:prior?.leaves||[],calendar:prior?.calendar||[],circulars:prior?.circulars||[]}));
      if((teacher||family)&&actor.permissions.includes('timetable.view')&&!actor.disabledFeatures.has('TIMETABLE'))
        feeds.timetable=delta(await academicRows(token,actor,studentId||undefined),prior?.timetable||[]);
      const noticeRows=actor.permissions.includes('noticeboard.view')&&!actor.disabledFeatures.has('DIGITAL_NOTICE_BOARD')
        ?await notices(db,actor,studentId||undefined):null;
      if(noticeRows&&!interactive)feeds.notices=delta(noticeRows.map(({filePaths,fileVersion,...safe})=>safe),prior?.notices||[]);
      if(interactive){
        const owner={profileId:context.activeProfile.profileId,institutionId:context.activeProfile.tenantId};
        const target={profileId:a.profileId,institutionId:school,campusId,role:a.roleCode};
        const ok=await runSchoolOperation(token,owner,target,async()=>{
          if(family&&studentId&&input.familyRecords)Object.assign(feeds,await familyRecords(actor,campusId,studentId,
            {fees:prior?.fees||[],library:prior?.library||[],exams:prior?.exams||[]},year));
          const media=input.mediaTarget;
          const requested=media?.campusId===campusId&&media.groupId===(studentId||campusId)?media:undefined;
          if(homework){
            homeworkFeed=await attachmentDelta(token,school,'homework',work,prior?.homework||[],true,true,true,requested?.name==='homework'?requested.id:undefined);
          }
          if(noticeRows)feeds.notices=await attachmentDelta(token,school,'notice',noticeRows,prior?.notices||[],true,true,true,requested?.name==='notices'?requested.id:undefined);
          const context:Record<string,unknown>={permissions:actor.permissions,disabled:[...actor.disabledFeatures]};
          if(allowed.includes('privateDraft')){
            const versions=await draftVersions(db,school,campusId,actor.profileId,actor.roleCode);
            context.drafts=Object.fromEntries((['homework','message'] as const)
              .filter(kind=>canDraft(actor,kind)).map(kind=>[kind,versions[kind]??null]));
          }
          if(allowed.includes('employeeLeave')){
            const leave=await getOwnLeaveSummary({token,institutionId:school});
            if(leave.ok)context.leave={balances:leave.balances,requests:leave.requests.map(({leave_type,from_date,to_date,total_days,status})=>
              ({leave_type,from_date,to_date,total_days,status}))};
          }
          if(allowed.includes('publishWork')){
            const lookup=await listHomeworkLookups({token,institutionId:school,campusId});
            if(lookup.ok&&lookup.canCreate){
              const teaching=lookup.teaching?.filter(t=>ids.includes(t.sectionId))||[];
              context.editor={settings:lookup.settings,teaching,
                periods:lookup.periods?.filter(t=>ids.includes(t.sectionId)&&t.campusId===campusId),
                subjects:lookup.subjects.filter(s=>teaching.some(t=>!t.subjectId||s.id===t.subjectId)),
                courses:lookup.courses.filter(c=>sections.some(s=>s.courseId===c.id)),
                academicYears:lookup.academicYears.filter(y=>sections.some(s=>s.yearId===y.id)),
                sections:lookup.sections.filter(s=>ids.includes(s.id)&&s.campusId===campusId)};
            }
            const classes=[];
            for(const s of sections){
              const {students,groups}=await editor(db,school,{...actor,allowedCampusIds:[campusId]},s.id,day);
              classes.push({id:s.id,title:s.label,body:'',courseId:s.courseId,yearId:s.yearId,date:day,until:null,
                students,groups});
            }
            feeds.classes=delta(classes,prior?.classes||[]);
          }
          feeds.context=delta([{id:'context',title:'',body:'',date:day,until:null,context}],prior?.context||[]);
          if(allowed.includes('alertRead')){
            const alerts=await alertPage({...actor,allowedCampusIds:[campusId]},'all',50,0,studentId||undefined);
            feeds.alerts=delta(alerts.map(r=>{
              const metaJson=Object.fromEntries(['homeworkId','noticeId','circularId','studentId','deepLink','dueAt','reminderRuleType']
                .filter(k=>typeof r.meta_json?.[k]==='string').map(k=>[k,r.meta_json?.[k]]));
              const actionable=!studentId||r.units?.includes(studentId);
              return {id:r.thread_id,title:String(r.thread_title||''),body:'',date:day,until:null,
                threadId:r.thread_id,threadType:r.thread_type,metaJson,updatedAt:r.updated_at,
                unreadCount:r.unread_count,isUnread:r.is_unread,isArchived:false,
                action:actionable?r.action:null,deadline:actionable?r.due_at:null,
                lastMessage:r.message_id?{messageId:r.message_id,priority:r.priority,createdAt:r.message_created_at,
                  body:r.message_body?.slice(0,500),truncated:r.message_body?.length>500}:null};
            }),prior?.alerts||[]);
          }
          if(!actor.disabledFeatures.has('DASHBOARD')&&actor.permissions.some(p=>['dashboard.view','dashboard.manage'].includes(p))){
            const result=await transaction(c=>landing(c,actor,'landing',{institutionId:school,profileId:a.profileId,
              ...(studentId?{studentId}:{campusId})}));
            if('current' in result&&result.campusId===campusId&&result.studentId===(studentId||undefined)){
              const {serverTime,campuses,canManage,...model}=result;
              if(model.available.widgets.includes('attendance')&&!family){
                const report=await getAttendanceCompliance({token,institutionId:school,campusId,month:day.slice(0,7)});
                if(report.ok){
                  const total=(key:string)=>report.rows.reduce((n,r)=>n+Number(r[key]||0),0);
                  model.data.attendance={month:report.month,expected:total('expected_periods'),
                    marked:total('actual_periods'),sessions:report.diagnostics.sessions};
                }
              }
              feeds.landing=delta([{id:'landing',title:result.title,body:'',date:day,until:null,model}],prior?.landing||[]);
            }
          }
          if(allowed.includes('chat'))try{
            const base={institutionId:school,campusId};
            const rooms=z.object({rooms:z.array(z.object({room:z.string(),label:z.string(),latest:z.string().nullish()}).passthrough())})
              .safeParse(await messaging(token,'rooms',base,studentId||undefined));
            if(rooms.success){
              const chats=[],files=[];
              let remaining=5;
              for(const room of rooms.data.rooms){
                const history=room.latest&&remaining-->0?await messaging(token,'history',{...base,room:room.room},studentId||undefined):null;
                const messages=history?z.object({messages:z.array(z.object({id:z.string(),mime:z.string().nullish()}).passthrough())})
                  .parse(history).messages.slice(0,10):[];
                for(const m of messages)if(m.mime&&files.length<4){
                  const imageRevision=createHash('sha256').update(JSON.stringify([room.room,m.id,m.mime])).digest('hex');
                  files.push({id:m.id,imageRevision,room:room.room,title:'Attachment',body:'',until:null,date:day});
                }
                chats.push({id:createHash('sha256').update(room.room).digest('hex'),title:room.label,body:'',
                  date:day,until:null,room,messages,hasHistory:!room.latest||!!history});
              }
              const attachments=delta(files,prior?.chatFiles||[]);
              let budget=2800000;
              for(const file of attachments.changed){
                if(prior?.chatFiles?.some(v=>v.id===file.id&&v.savedMedia===file.imageRevision))continue;
                const result=await messaging(token,'file',{...base,room:file.room,id:file.id},studentId||undefined);
                if('file' in result&&result.file.data.length<=budget){
                  budget-=result.file.data.length;
                  Object.assign(file,{media:'data:'+result.file.mime+';base64,'+result.file.data});
                }else Object.assign(file,{mediaDeferred:true});
              }
              feeds.chatFiles=attachments;
              feeds.chats=delta(chats,prior?.chats||[]);
            }
          }catch(error){
            if(!(error instanceof AccessDenied||error instanceof SetupConflict))throw error;
          }
          return true;
        });
        if(!ok)return null;
      }
    }
    output.push({id,campusId,label:group.fullName,...(extended?{feeds}:{}),
      actions:allowed,
      dashboard:verified&&!feeds.landing?delta(await workspaceRows(actor,campusId,day,studentId||undefined),prior?.dashboard||[]):null,
      homework:homeworkFeed,
      attendance:attendance?delta(register,prior?.attendance||[]):null});
  }
  if(input.history)return null;
  if(output.some(g=>g.attendance?.changed.length||g.homework?.changed.length||g.dashboard?.changed.length||
    Object.values(g.feeds||{}).some(f=>f.changed.length)))
    await auditSchoolDownload(db,a,output.length);
  const offlineDays=verified?Math.min(context.activeProfile.offlineAccessDays,profile.offlineAccessDays,7):undefined;
  return {profileId:a.profileId,institutionId:school,role:a.roleCode,campusId:a.campusId??null,day,groups:output,offlineDays};
}
