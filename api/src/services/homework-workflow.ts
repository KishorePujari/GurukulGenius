import {z} from 'zod';
import * as repo from '../repositories/homework.js';
import {familyWards} from '../repositories/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {resolveTenantAccessFromToken,requestedScope} from './tenant-access-service.js';
import {dailyWork} from './daily-work.js';
import {working,plusDays,emptySchedule} from './schedule-rules.js';
import {saveFile} from './managed-files.js';
import {randomUUID} from 'node:crypto';

export const mode=z.enum(['PRACTICE','CLASSROOM','TEXT','FILE','BOTH','ANY']);
const uuid=z.string().uuid();
export const publishing={mode:mode.optional(),recipients:z.array(uuid).min(1).max(500).nullable().optional(),
  group:z.string().trim().max(60).optional(),sections:z.array(uuid).max(20).optional(),
  publishAt:z.string().datetime().nullable().optional(),revision:z.number().int().positive().optional()};
export const upsertSchema = z.object({
  ...publishing,
  token: z.string().min(10),
  homeworkId: z.string().uuid().optional(),
  institutionId: z.string().uuid().optional(),
  campusId: z.string().uuid().optional(),
  courseId: z.string().uuid(),
  sectionId: z.string().uuid(),
  subjectId: z.string().uuid().optional(),
  academicYearId: z.string().uuid().optional(),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  contentLanguageCode: z.string().max(16).optional(),
  secondaryLanguageCode: z.string().max(16).nullable().optional(),
  assignmentType: z.enum(['WRITTEN', 'WORKSHEET', 'PROJECT', 'QUIZ', 'PRACTICAL', 'READING', 'CUSTOM']).optional(),
  difficultyLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  estimatedTimeMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  maxMarks: z.coerce.number().min(0).max(1000).nullable().optional(),
  dueAt: z.string().min(10).nullish(),
  allowResubmission: z.boolean().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']).optional()
});
const base={institutionId:uuid,campusId:uuid};
const target={...base,homeworkId:uuid,studentId:uuid};
export const action=z.discriminatedUnion('action',[
  z.object({...base,action:z.literal('close'),homeworkId:uuid,revision:z.number().int().positive()}),
  z.object({...base,action:z.literal('editor'),sectionId:uuid,date:z.string().date(),exclude:uuid.optional()}),
  z.object({institutionId:uuid,action:z.literal('settings'),settings:z.object({mode,completion:z.enum(['TEACHER','STUDENT','PARENT','FAMILY']),
    minutes:z.number().int().min(1).max(720),approval:z.boolean(),workingDays:z.boolean(),reminders:z.boolean()})}),
  z.object({...target,action:z.literal('submit'),answer:z.string().trim().max(6000).default(''),file:z.string().max(16000000).optional(),
    filename:z.string().trim().min(1).max(180).optional(),attempt:uuid.nullable()}),
  z.object({...target,action:z.literal('review'),attempt:uuid.nullable(),outcome:z.enum(['Reviewed','Completed','Incomplete','Resubmit']),
    feedback:z.string().trim().max(2000),marks:z.number().min(0).max(1000).nullable()})
]);
function deny():never{throw new SetupConflict('Not allowed for this homework.');}
export async function workflow(token:string,d:z.infer<typeof action>,offline?:{receipt:Receipt;revision:number;version:string|null}){
  const id=d.institutionId;
  const auth=await resolveTenantAccessFromToken({token,...requestedScope({...d,token}),
    linkedStudentCampus:async(actor,campus)=>(await familyWards(id,actor)).some(w=>w.campusId===campus)});
  if(!auth.ok)deny();
  const a=auth.access;
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const manage=!family&&a.permissions.includes('homework.manage');
  if((a.tenantId!==id&&!a.isCompanyRole)||(!manage&&!a.permissions.includes('homework.view'))||
    a.disabledFeatures.has('HOMEWORK')||a.disabledFeatures.has('COMMUNICATION_HOMEWORK'))deny();
  return workflowTransaction(offline?.receipt,a,async c=>{
    if(d.action==='settings'){
      if(!manage||!repo.settingsAdmin(a))deny();
      await repo.configure(c,id,a,d.settings);
      return {ok:true};
    }
    if(!a.allowedCampusIds.includes(d.campusId))deny();
    if(d.action==='close'){
      if(!manage)deny();
      await repo.closePublished(c,id,a,d.campusId,d.homeworkId,d.revision);
      return {ok:true};
    }
    const settings=await repo.settings(c,id);
    if(d.action==='editor'){
      if(!manage)deny();
      const sections=await repo.teaching(c,id,a,await dailyWork(c,a,id,d.campusId));
      if(sections&&!sections.some(s=>s.sectionId===d.sectionId))deny();
      const {plan,...data}=await repo.editor(c,id,{...a,allowedCampusIds:[d.campusId]},d.sectionId,d.date,d.exclude);
      let date=d.date;
      if(settings.workingDays)for(let n=0;n<60&&!working(plan||emptySchedule(),date,d.sectionId);n++)date=plusDays(date,1);
      return {ok:true,...data,date};
    }
    const w=d.homeworkId,s=d.studentId;
    const h=await repo.lock(c,id,w,s,d.campusId);
    if(!h||h.submission_mode==='PRACTICE')deny();
    const last=await repo.attempt(c,id,w,s);
    if(offline && (h.revision!==offline.revision || (last?.attempt_version??null)!==offline.version))
      throw new SetupConflict('Homework or feedback changed. Review before retrying.');
    const classroom=h.submission_mode==='CLASSROOM';
    if(d.action==='submit'){
      if(!family||!(await familyWards(id,a,c)).some(r=>r.studentId===s&&r.campusId===d.campusId))deny();
      if(h.status!=='PUBLISHED'||(last&&!h.allow_resubmission))deny();
      if(classroom&&(d.file||d.answer||![a.roleCode,'FAMILY'].includes(settings.completion)))deny();
      if(!classroom){
        if(!d.file&&!d.answer)throw new SetupConflict('Add an answer or file.');
        if((['TEXT','BOTH'].includes(h.submission_mode)&&!d.answer)||(['FILE','BOTH'].includes(h.submission_mode)&&!d.file)
          ||(h.submission_mode==='TEXT'&&d.file)||(h.submission_mode==='FILE'&&d.answer))throw new SetupConflict('Check the required answer format.');
      }
      if((last?.id??null)!==d.attempt)throw new SetupConflict('Submission changed. Reopen homework.');
      let file;
      if(d.file){
        const match=/^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/]+=*)$/.exec(d.file);
        if(!match||!d.filename)throw new SetupConflict('Choose a JPEG, PNG or PDF.');
        const ext=match[1]==='application/pdf'?'pdf':match[1]==='image/png'?'png':'jpg';
        const url='/uploads/homework-answers/'+w+'-'+randomUUID()+'.'+ext;
        const ref=await saveFile(id,a.accountId,url,Buffer.from(match[2]!,'base64'),c,d.campusId);
        file={url,name:d.filename,type:ref.mime,size:ref.bytes};
      }
      await repo.submit(c,id,w,s,a.profileId,(last?.attempt_number||0)+1,d.answer,classroom,file);
    }else{
      if(!manage||a.roleCode==='TEACHER'&&h.assigned_by_profile_id!==a.profileId)deny();
      if((last?.id??null)!==d.attempt)throw new SetupConflict('A newer attempt is available. Reopen homework.');
      if(!last&&!classroom)deny();
      if(d.outcome==='Resubmit'&&!h.allow_resubmission)throw new SetupConflict('Enable resubmission first.');
      if(d.marks!==null&&(h.max_marks==null||d.marks>Number(h.max_marks)))throw new SetupConflict('Check maximum marks.');
      const attempt=last?.id||await repo.submit(c,id,w,s,a.profileId,1,'',true);
      await repo.evaluate(c,id,w,attempt,a,d.outcome,d.marks,d.feedback);
    }
    await repo.audit(c,id,a,'HOMEWORK_'+d.action.toUpperCase(),{homeworkId:w,studentId:s,campusId:d.campusId});
    return {ok:true};
  });
}
