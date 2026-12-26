import {z} from 'zod';
import {env} from '../config.js';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import * as repo from '../repositories/enrollment.js';
import * as portal from '../repositories/admission-portal.js';
import {crmActions,crmAction} from './admissions-crm.js';
import {front,policy,wake} from '../repositories/admissions-crm.js';
import {application,contact,configure,feesEnabled,intakePolicy} from './admission-portal.js';
import {applicationAnswers,proofPlan,questions,validateRegistration} from './registration-answers.js';
import {storeRegistration} from '../repositories/registration-answers.js';
import {issue,plans} from '../repositories/fees.js';
import {yearActions,yearTransition} from './year-transition.js';
import {automatic,documentAction,documentActions,issueDocument,kindSchema} from './student-documents.js';
import * as school from '../repositories/timetable.js';
import type {Client,Row} from '../repositories/people-import.js';
import {processRows} from './people-import.js';
import {admissionChannels,inviteAdmittedParent} from './invitations.js';
import {AccessDenied} from './timetable.js';
import {transfer,transferRights} from './student-transfers.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';

const uuid=z.string().uuid(),name=z.string().trim().min(1).max(80).regex(/\p{L}/u);
const base=z.object({mode:z.enum(['admissions','lifecycle'])});
const scope=base.extend({institutionId:uuid,campusId:uuid});
export const actions=z.enum(['portal','publish','merit','proofs','offer','wards','schools','options','list','capacity','enquire','apply','details','schedule','score','exempt','reject','reserve','verify','approve','cancel','history','move','transfer','exit','issue',...crmActions,...yearActions,...documentActions]);
const stages=z.enum(['Enquiry','Applied','Scheduled','Qualified','Unsuccessful','Waiting','Reserved','Verified','Admitted','Rejected','Cancelled']);
export const assessment=z.object({kind:z.enum(['Written','Interview','Practical']),at:z.string().datetime(),
  venue:name,maximum:z.number().int().min(1).max(1000),pass:z.number().int().min(1)})
  .refine(v=>v.pass<=v.maximum,'Pass mark exceeds maximum marks.');
const evidence=z.enum(['Verified','Missing','Resubmit']);
const check=evidence.or(z.literal('Not required'));
const checklist=z.object({birth:check,guardian:check,school:check});
type Action=z.infer<typeof actions>;
type Scope=z.infer<typeof scope>;
const identity=z.object({id:uuid,version:z.number().int().positive()});
const placement=z.object({section:uuid,roll:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./_-]{0,39}$/)});
const note=z.string().trim().min(3).max(200);
const move=placement.extend({destination:uuid,kind:z.enum(['Promoted','Detained','Transferred']),reason:note});
const fail=(message:string):never=>{throw new SetupConflict(message);};
function deny():never {throw new AccessDenied('Enrollment unavailable for this profile or campus.');}
const parent=(a:Actor)=>a.roleCode==='PARENT';
export function rights(a:Actor,mode:Scope['mode'],action:Action) {
  const has=(p:string)=>a.permissions.includes(p);
  const life=mode==='lifecycle';
  if (a.disabledFeatures.has('STUDENT_MANAGEMENT')||(!life&&a.disabledFeatures.has('ADMISSIONS'))||a.roleCode==='STUDENT') deny();
  const manage=!parent(a)&&has('admissions.manage'),approve=!parent(a)&&has('admissions.approve');
  const promote=has('students.promote'),issue=has('certificates.manage');
  const transfers=transferRights(a);
  const transferAccess=promote&&(transfers.requestTransfer||transfers.reviewTransfer);
  if(action==='transfer'){
    if(!life||!transferAccess)deny();
    return {promote,issue,...transfers};
  }
  if (life?(parent(a)||!(promote||issue)):!(manage||approve||has('admissions.view'))) deny();
  if (!['schools','options','list'].includes(action)) {
    if (life!==['history','move','exit','issue',...yearActions,...documentActions].includes(action)) deny();
    if (life?(action==='issue'||documentActions.some(op=>op===action)?!issue:action!=='history'&&!promote):
      ['approve','reject','exempt','offer'].includes(action)?!approve:
      action==='merit'?!(manage||approve):
      action==='details'?!(manage||approve||parent(a)):!(manage||(parent(a)&&['enquire','apply'].includes(action)))) deny();
  }
  return life?{promote,issue,requestTransfer:promote&&transfers.requestTransfer,
    reviewTransfer:promote&&transfers.reviewTransfer}:{manage,approve,parent:parent(a)};
}
export function transition(status:string,action:Action,full:boolean) {
  if (['cancel','reject'].includes(action)&&stages.safeParse(status).success&&!['Cancelled','Rejected','Admitted'].includes(status))
    return action==='cancel'?'Cancelled':'Rejected';
  if (action==='apply'&&['Enquiry','Applied'].includes(status)) return 'Applied';
  if (action==='schedule'&&['Applied','Scheduled','Unsuccessful'].includes(status)) return 'Scheduled';
  if (action==='exempt'&&status==='Applied') return 'Qualified';
  if (action==='reserve'&&['Qualified','Waiting'].includes(status)) return full?'Waiting':'Reserved';
  if (action==='verify'&&status==='Reserved') return 'Verified';
  if (action==='approve'&&status==='Verified') return 'Admitted';
  return fail('This action is not available at the current application stage.');
}
export function movement(kind:string,old:{year:string;start:string;course:string;section:string},target:repo.Section) {
  if (kind==='Transferred') {
    if (target.year!==old.year||target.id===old.section||old.course!==target.course) fail('Choose a different section in the same course and year.');
  } else if (!old.start||target.start<=old.start||(kind==='Detained')!==(target.course===old.course)) {
    fail('Choose a later year. Retain the course for detention or change it for promotion.');
  }
}
const full=(t:repo.Section)=>t.seats!==null&&t.used>=t.seats;
const find=(rows:repo.Section[],id:string)=>rows.find(x=>x.id===id)??fail('Choose an active class or section in this campus.');

export async function execute(c:Client,a:Actor,s:Scope,action:Action,body:unknown) {
  const access=rights(a,s.mode,action);
  const life=s.mode==='lifecycle';
  if(yearActions.some(op=>op===action))return yearTransition(c,a,s,action,body);
  if (action==='list') {
    const {search,page}=z.object({search:z.string().trim().max(80).default(''),page:z.number().int().min(1).max(100000).default(1)}).parse(body);
    const stage=life?undefined:z.object({stage:stages.optional()}).parse(body).stage;
    const items=await repo.list(c,s,life,parent(a)?a.accountId:null,search,page,stage);
    const sections=(await repo.sections(c,s,!life)).filter(x=>life||x.current);
    const inviteChannels=access.approve?await admissionChannels(c,s,a):[];
    return {items:items.slice(0,25),more:items.length>25,access,inviteChannels,sections:parent(a)?sections.map(({id,course,label,term})=>({id,course,label,term})):sections};
  }
  if (!['history','details'].includes(action)) await repo.lock(c,s);
  if(documentActions.some(op=>op===action))return documentAction(c,s,a,action,body);
  if (life) {
    const {id}=z.object({id:uuid}).parse(body);
    const old=await repo.student(c,s,id);
    if (!old) deny();
    const history=await repo.history(c,s,id);
    if (action==='history') return {history};
    const {revision}=z.object({revision:z.string()}).parse(body);
    if (old.revision!==revision) fail('Student record changed. Refresh and try again.');
    const prior=history.find((x:{kind:string})=>['Withdrawn','Alumni'].includes(x.kind));
    const snapshot={school:old.school,campus:old.campus,name:old.name,admission:old.admission,
      course:old.course,label:old.label,term:old.term,section:old.section};
    if (action==='issue') {
      const {kind}=kindSchema.parse(body);
      const reference=await issueDocument(c,s,a,id,kind,prior?.details.snapshot);
      return {reference,history:await repo.history(c,s,id)};
    } else {
      if (!old.active||!old.enrollment) fail('An active enrollment is required.');
      if (action==='exit') {
        const {kind,reason}=z.object({kind:z.enum(['Withdrawn','Alumni']),reason:note,cleared:z.literal(true)}).parse(body);
        await repo.place(c,s,id,a,false);
        await repo.event(c,s,id,a,kind,{snapshot,reason,cleared:true});
        await automatic(c,s,a,id,'exit',snapshot);
      } else {
        const input=move.parse(body);
        if(input.destination!==s.campusId)fail('Request a campus transfer for approval.');
        const dest={...s,campusId:input.destination};
        const t=find(await repo.sections(c,dest),input.section);
        movement(input.kind,old,t);
        if (full(t)) fail('No seats remain in this section.');
        await repo.place(c,s,id,a,input.kind==='Transferred',dest.campusId,t,input.roll);
        const next={course:t.course,label:t.label,term:t.term,section:t.id};
        await repo.event(c,s,id,a,input.kind,{snapshot,reason:input.reason,next});
        await automatic(c,dest,a,id,'placement');
      }
    }
    await repo.audit(c,s,a,action,id);
    return {history:await repo.history(c,s,id)};
  }
  if(crmActions.some(op=>op===action))return crmAction(c,s,a,action,body);
  const sections=(await repo.sections(c,s,true)).filter(t=>t.current);
  if(['portal','publish','merit'].includes(action)){
    const section=find(sections,z.object({section:uuid}).parse(body).section);
    return configure(c,s,a,section,action,body);
  }
  if (action==='capacity'||action==='enquire') {
    const t=find(sections,z.object({section:uuid}).parse(body).section);
    if (action==='capacity') {
      const seats=z.object({seats:z.number().int().min(1).max(10000)}).parse(body).seats;
      if (seats<t.used) fail('Capacity is below enrolled and reserved seats.');
      await repo.capacity(c,s,t.id,seats,t.classOnly);
      await wake(c,s,t.id);
      await repo.audit(c,s,a,action,t.id);
      return {};
    }
    if (env.STUDENT_PII_SECRET.trim().length<32) fail('Configure STUDENT_PII_SECRET before accepting applications.');
    const data=contact.parse(body);
    const source=z.object({source:z.enum(['Walk-in','Telephone','Referral','Website']).default('Walk-in')}).parse(body).source;
    const id=await repo.enquire(c,s,t.id,a,data,source,t.classOnly);
    await repo.audit(c,s,a,action,id);
    return {id};
  }
  const {id,version}=identity.parse(body);
  const req=await repo.request(c,s,id,['approve','verify','details','apply'].includes(action));
  if(parent(a)&&req?.owner!==a.accountId)deny();
  if (!req||req.version!==version) fail('Application changed. Refresh before continuing.');
  const intake=await portal.intake(c,s,id);
  if(action==='details'){
    await repo.audit(c,s,a,action,id);
    const settings=await intakePolicy(c,s,intake?.board_id);
    return {form:req.form,parent:req.data.parent,relation:req.data.relation,revision:settings.publishedRevision,
      fields:questions(settings,'Application'),admission:parent(a)?[]:questions(settings,'Admission')};
  }
  const targets=req.offering&&!sections.some(x=>x.id===req.section)
    ?(await repo.sections(c,s,true,req.offering)).filter(x=>x.current):sections;
  const t=['cancel','reject'].includes(action)?undefined:find(targets,req.section);
  if(action==='proofs'){
    await repo.audit(c,s,a,action,id);
    return {files:await portal.files(c,s,id,true)};
  }
  if(intake?.amount&&!intake.paid_at&&!['cancel','reject','apply'].includes(action))fail('Application fee payment is pending.');
  if(intake?.reference&&!intake.paid_at&&['cancel','reject'].includes(action))fail('Resolve the pending payment first.');
  if(action==='offer'){
    if(!intake||req.status!=='Verified'||intake.accepted)fail('Verify the public application before offering admission.');
    const {days}=z.object({days:z.number().int().min(1).max(90)}).parse(body);
    await portal.letter(c,s,id,days);
    await repo.audit(c,s,a,action,id);
    return {status:'Offer available on the private tracking page.'};
  }
  const review=async(status:string,fields:Parameters<typeof repo.review>[4])=>{
    await repo.review(c,s,id,status,fields);
    await repo.audit(c,s,a,action,id);
    return {status};
  };
  if(action==='score'){
    if(req.status!=='Scheduled'||!req.assessment)fail('Schedule an assessment first.');
    const exam=assessment.parse(req.assessment);
    if(Date.parse(exam.at)>Date.now())fail('The assessment has not started.');
    const {marks}=z.object({marks:z.number().int().min(0).max(exam.maximum)}).parse(body);
    return review(marks>=exam.pass?'Qualified':'Unsuccessful',{assessment:{...exam,marks}});
  }
  const first=action==='reserve'&&t&&await policy(c,s)?await front(c,s,t.id):null;
  const status=transition(req.status,action,!!t&&full(t)||!!first&&first!==id);
  if(action==='apply'){
    if(env.STUDENT_PII_SECRET.trim().length<32)fail('Configure STUDENT_PII_SECRET before submitting applications.');
    const settings=await intakePolicy(c,s,intake?.board_id),form=application.parse(body);
    return review(status,{form:{...form,registration:applicationAnswers(settings,body,req.data,form),
      ...proofPlan(settings,form.previous)}});
  }
  if(action==='schedule')return review(status,{assessment:assessment.parse(body)});
  if(action==='exempt'){
    const {reason}=z.object({reason:z.enum(['Direct admission','Age-based intake','Transfer policy'])}).parse(body);
    return review(status,{assessment:{kind:'Exempt',reason}});
  }
  if(action==='reject'){
    const {reason}=z.object({reason:z.enum(['Eligibility','Assessment','Incomplete documents','No vacancy','Duplicate'])}).parse(body);
    const result=await review(status,{reason});
    await wake(c,s,req.section);
    return result;
  }
  let student:string|undefined,plan:string|undefined,documents:string|undefined,admission:string|undefined;
  if (action==='verify') {
    const checks=checklist.parse(body);
    const requested:string[]=req.form?.documents??['birth','guardian','school'];
    for(const kind of ['birth','guardian','school'] as const){
      if(!requested.includes(kind))checks[kind]='Not required';
      else if(checks[kind]==='Not required'&&(req.form?.requiredDocuments?.includes(kind)??(kind!=='school'||req.form?.previous)))
        fail('Check the requested documents before clearing the application.');
    }
    if(Object.values(checks).some(v=>v==='Missing'||v==='Resubmit'))return review('Reserved',{checks});
    const proof=z.object({confirmed:z.literal(true),mobile:z.string().regex(/^\d{10}$/)}).parse(body);
    if (proof.mobile!==req.data.mobile) fail('Verified parent mobile does not match the application.');
    documents=Object.entries(checks).filter(([,v])=>v==='Verified').map(([k])=>k+' proof').join(', ')||'No documents requested';
    await repo.verify(c,s,id,documents,checks);
    await repo.audit(c,s,a,action,id);
    return {status};
  }
  let invitation;
  if (action==='approve'&&t) {
    if(intake&&!intake.accepted)fail('Awaiting offer acceptance.');
    const settings=await intakePolicy(c,s,intake?.board_id);
    const previous=req.form?.registration;
    const additional=validateRegistration(settings.publishedRevision,questions(settings,'Admission'),
      (body as {registration?:unknown}).registration,previous?.answers);
    const {delivery}=z.object({delivery:z.enum(['MANUAL','SMS','NONE']).default('NONE')}).parse(body);
    if (t.seats!==null&&t.used>t.seats) fail('Capacity exceeded. Review reservations.');
    if(await repo.alreadyEnrolled(c,s,id,t.year,req.form?.dob))
      fail('A matching student is already enrolled this year. Review the existing enrollment before continuing.');
    const input=z.object({roll:placement.shape.roll,plan:z.string().trim().min(1).max(80)}).parse(body);
    plan=input.plan;
    const feeScope={...s,yearId:t.year};
    if(intake?.plan){
      if(a.disabledFeatures.has('FEES_MANAGEMENT')||!await feesEnabled(c,s))fail('Fees are disabled.');
      plan=(await plans(c,feeScope)).find((p:{id:string})=>p.id===intake.plan)?.name??fail('Fee plan unavailable.');
    }
    admission='ADM-'+id.replaceAll('-','').slice(0,12).toUpperCase();
    const d:repo.Contact=req.data;
    const contacts=d.relation==='Father'?[d.parent,d.mobile,'','']:['','',d.parent,d.mobile];
    const rows:Row[]=[{line:1,values:[admission,d.first,d.last,t.course.trim(),t.label.trim(),input.roll,...contacts]}];
    const ctx={...s,accountId:a.accountId,profileId:a.profileId,kind:'students' as const};
    const admissionContext={classOnly:t.classOnly?t:undefined,rules:settings.rules,answers:{...previous?.answers,...additional?.answers,
      'identity.dateOfBirth':req.form?.dob,'identity.gender':req.form?.gender,
      'academic.previousSchoolName':req.form?.previous,'academic.boardId':settings.boardId||''}};
    const preview=await processRows(c,ctx,rows,undefined,admissionContext);
    if (!preview.jobId||rows[0].offering!==t.offering||rows[0].section!==(t.classOnly?undefined:t.id))
      fail(preview.preview?.[0].errors.join(' ')||'Check class or section assignment.');
    await processRows(c,ctx,rows,preview.jobId,admissionContext);
    student=await repo.admitted(c,s,admission);
    if(req.form)await repo.completeProfile(c,s,student,req.form,settings.boardId);
    if(additional)await storeRegistration(c,s,student,{revision:additional.revision,
      answers:{...previous?.answers,...additional.answers},labels:{...previous?.labels,...additional.labels}});
    if(intake?.plan){
      const invoice=await issue(c,feeScope,a.profileId,intake.plan,student);
      await portal.billed(c,s,id,invoice);
      await repo.audit(c,s,a,'invoice',invoice);
    }
    if (delivery!=='NONE') invitation=await inviteAdmittedParent(c,s,a,student,delivery);
    await repo.event(c,s,student,a,status,{application:id,plan,section:t.classOnly?null:t.id,offering:t.offering,term:t.term,course:t.course,label:t.label});
    await automatic(c,s,a,student,'admission');
  }
  await repo.update(c,s,id,status,documents,student,plan);
  if(action==='cancel'||action==='reserve')await wake(c,s,req.section);
  await repo.audit(c,s,a,action,id);
  return {status,admission,invitation};
}

export async function enrollment(token:string,raw:string,body:unknown) {
  const action=actions.parse(raw);
  if (action==='wards') {
    const {institutionId}=z.object({institutionId:uuid}).strict().parse(body);
    const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:institutionId});
    if (!auth.ok || auth.access.tenantId!==institutionId || !['PARENT','STUDENT'].includes(auth.access.roleCode)
      || auth.access.disabledFeatures.has('STUDENT_MANAGEMENT')) deny();
    return {wards:await school.familyWards(institutionId,auth.access)};
  }
  const {mode}=base.parse(body);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const s=action==='schools'||action==='options'?undefined:scope.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,
    linkedStudentCampus:target&&mode==='admissions'&&['list','enquire','apply','details'].includes(action)?
      async(profile,id)=>profile.roleCode==='PARENT'&&(await school.wards(target,profile)).some(w=>w.campusId===id):undefined});
  if (!auth.ok) deny();
  const a=auth.access;
  rights(a,mode,action);
  if (!target) return {schools:await school.schools(a)};
  const opts=await school.options(target,a);
  if (!s) return {campuses:opts.campuses};
  const ensure=async(id:string)=>{
    if (!opts.campuses.some((x:{id:string})=>x.id===id)) deny();
    for (const featureCode of mode==='admissions'?['STUDENT_MANAGEMENT','ADMISSIONS']:['STUDENT_MANAGEMENT']) {
      if (!(await resolveFeatureFlag({institutionId:target,campusId:id,featureCode})).isEnabled) deny();
    }
  };
  await ensure(s.campusId);
  if(action==='transfer')return transaction(c=>transfer(c,a,s,body,token));
  return transaction(c=>execute(c,a,s,action,body));
}
