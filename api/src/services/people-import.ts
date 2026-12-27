import {prepare,type Plan} from './import-plan.js';
import {sections} from '../repositories/enrollment.js';
import {reconcile} from './import-reconciliation.js';
import {existing,type Match} from '../repositories/import-reconciliation.js';
import { createHmac } from 'node:crypto';
import { env } from '../config.js';
import { context, findJob, previewJob, saveRows, type Client, type Row, type Scope } from '../repositories/people-import.js';
import { categories, employment, ImportError, type Kind } from './import-workbook.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

export function mayImport(actor:TenantAccessProfile,kind:Kind) {
  const staff = kind==='staff';
  return actor.permissions.includes(staff?'hr.manage':'students.manage') &&
    !actor.disabledFeatures.has(staff?'STAFF_MANAGEMENT':'STUDENT_MANAGEMENT');
}

type Context=Extract<Awaited<ReturnType<typeof context>>,{restricted:false}>;
function placement(ctx:Context,row:Row){
  const v=row.values;
  const matches=ctx.sections.filter(c=>c.name.trim().toUpperCase()===v[3].toUpperCase()&&c.label.trim().toUpperCase()===v[4].toUpperCase());
  if(matches.length!==1)return;
  const {section,offering,course,year}=matches[0];
  Object.assign(row,{section:section??undefined,offering,course,year});
  return section??offering;
}

export function validate(kind:Kind,rows:Row[],ctx:Context,owners?:Map<number,Match|null>) {
  const fields = ['identity.admissionNumber','identity.firstName','identity.lastName','academic.courseId',
    'academic.sectionId','academic.rollNumber','parents.father.firstName','parents.father.mobileNumber',
    'parents.mother.firstName','parents.mother.mobileNumber'];
  const automatic = ['identity.studentUniqueId','identity.fullName','academic.institutionId','academic.campusId','academic.academicYearId'];
  for (const rule of ctx.policies) {
    const column = fields.indexOf(rule.field_key);
    if (automatic.includes(rule.field_key)) continue;
    if ((rule.required && (column<0 || rows.some(r=>!r.values[column]))) ||
        (!rule.allowed && column>=0 && rows.some(r=>r.values[column]))) {
      throw new ImportError('Student field policy conflicts with this workbook: '+rule.field_key+'. Check the template or use Add Student.');
    }
  }
  const errors = new Map<number,string[]>();
  const seen = new Map<string,number>();
  const codes = new Set(ctx.codes), phones = new Set(ctx.phones), rolls = new Set(ctx.rolls);
  function error(n:number,text:string) {
    if (!errors.has(n)) errors.set(n,[]);
    errors.get(n)!.push(text);
  }
  const phone = /^\d{10}$/;
  const code = /^[a-z0-9][a-z0-9./_-]{0,39}$/i;
  const name = (s:string)=>s.length<=80 && /\p{L}/u.test(s) && !/^[=+@-]|[\x00-\x1f]/.test(s);
  for (const row of rows) {
    const {line,values:v} = row;
    const owner=owners?.get(line);
    function unique(label:string,value:string) {
      const key = label+':'+value;
      const prior = seen.get(key);
      if (prior) {
        error(line,label+' repeats row '+prior);
        error(prior,label+' repeats row '+line);
      } else seen.set(key,line);
    }
    const id = v[0].toUpperCase();
    if (!code.test(id)) error(line,'Invalid or missing code');
    else {
      unique('Code',id);
      if (codes.has(id)&&!owner) error(line,'Code already exists in this institution');
    }
    if (!name(v[1]) || (v[2] && !name(v[2]))) error(line,'Check first and last names');
    if (kind==='staff') {
      if (!phone.test(v[3])) error(line,'Mobile must have 10 digits');
      else {
        unique('Mobile',v[3]);
        if (phones.has(v[3])&&!owner?.mobile) error(line,'Mobile already used by staff');
      }
      if (!categories.includes(v[4].toUpperCase())) error(line,'Choose a category from the list');
      if (!employment.includes(v[5].toUpperCase())) error(line,'Choose an employment type from the list');
    } else {
      const target=owners?(row.section??row.offering):placement(ctx,row);
      if (!target) error(line,'Class and section must match one current-year offering');
      else {
        const section=row.section;
        const key = target+':'+v[5].toUpperCase();
        if (!code.test(v[5])) error(line,'Invalid or missing roll number');
        else {
          unique(section?'Section roll':'Class roll',key);
          if (rolls.has(key)&&(!owner?.placement||owner.detail?.toUpperCase()!==v[5].toUpperCase()))
            error(line,'Roll number already assigned in this '+(section?'section':'class'));
        }
      }
      if (!v[6] && !v[8]) error(line,'At least one parent is required');
      for (const i of [6,8]) {
        if ((v[i] || v[i+1]) && (!name(v[i]) || !phone.test(v[i+1]))) error(line,(i===6?'Father':'Mother')+': provide name and 10-digit mobile');
      }
    }
  }
  return rows.map(({line,values:v})=>({line,code:v[0].slice(0,40),name:(v[1]+' '+v[2]).slice(0,201),
    detail:(kind==='staff'?v[4]+' / '+v[5]:v[3]+' / '+v[4]+' / '+v[5]).slice(0,100),
    contacts:(kind==='staff'?[v[3]]:[v[7],v[9]]).filter(Boolean).map(n=>phone.test(n)?'******'+n.slice(-4):'Invalid'),
    errors:errors.get(line)||[]}));
}

type AdmissionContext={classOnly?:{offering:string};rules:{fieldKey:string;required:boolean;visible:boolean;editable:boolean}[];answers:Record<string,string>};
export async function processRows(client:Client,s:Scope,rows:Row[],jobId?:string,admission?:AdmissionContext,plan?:Plan,approved?:number[]) {
  const secret = env.STUDENT_PII_SECRET;
  if (secret.trim().length<32) throw new ImportError('Configure STUDENT_PII_SECRET (32+ characters) on the API before importing.');
  const job = jobId && await findJob(client,s,jobId);
  if (jobId && !job) throw new ImportError('Preview expired or belongs to another context. Preview again.');
  if (job?.completed_at) return {completed:true,count:job.row_count,jobId,created:job.row_count-job.updated_count,
    updated:job.updated_count,skipped:job.skipped_count,conflicts:job.conflict_count,replayed:true};
  const ctx = await context(client,s,rows,!!jobId,admission?.classOnly?.offering);
  if (!ctx) throw new ImportError('School or campus unavailable.');
  if (ctx.restricted) throw new ImportError('Your HR rules require additional fields. Use Add Staff for these records.');
  // Only single-student admission has a resolved board and verified answers outside workbook columns.
  if(admission&&s.kind==='students'&&rows.length===1){
    const configured=new Set(ctx.policies.map(p=>p.field_key));
    ctx.policies=admission.rules.filter(f=>configured.has(f.fieldKey)&&!(admission.classOnly&&f.fieldKey==='academic.sectionId')).map(f=>({
      field_key:f.fieldKey,allowed:f.visible&&f.editable,
      required:f.required&&!admission.answers[f.fieldKey]
    }));
  }
  if(plan?.policy){
    const supported=new Set(plan.fields.map(f=>f.fieldKey));
    const configured=new Set(ctx.policies.map(p=>p.field_key));
    ctx.policies=plan.policy.rules.filter(f=>configured.has(f.fieldKey)&&!supported.has(f.fieldKey)&&
      !(f.fieldKey==='academic.boardId'&&plan.board)&&f.fieldKey!=='academic.sectionId')
      .map(f=>({field_key:f.fieldKey,allowed:f.visible&&f.editable,required:f.required}));
  }
  if(plan){
    const issues=rows.map(()=>({errors:[] as string[]}));
    const recipients=prepare(plan,rows,issues);
    // Resolve class identifiers before comparing a saved placement.
    if(s.kind==='students')for(const row of rows)placement(ctx,row);
    const matches=await existing(client,s,rows,!!jobId,secret);
    const preview=validate(s.kind,rows,ctx,matches);
    preview.forEach((item,i)=>item.errors.push(...issues[i].errors));
    // Confirmation repeats this under the same institution lock as admissions.
    if(s.kind==='students'){
      const remaining=new Map((await sections(client,s,true)).filter(t=>t.current)
        .map(t=>[t.id,t.seats===null?Infinity:t.seats-t.used]));
      for(const [i,row] of rows.entries()){
        if(matches.has(row.line)||preview[i].errors.length)continue;
        const id=row.section??row.offering;
        const free=id&&remaining.get(id);
        if(!id||!free||free<=0)preview[i].errors.push('No seats available for this class or section.');
        else remaining.set(id,free-1);
      }
    }
    return {school:ctx.school,campus:ctx.campus,...await reconcile(client,s,plan,rows,preview,matches,recipients,secret,job,jobId,approved)};
  }
  const preview = validate(s.kind,rows,ctx);
  const invalid = preview.filter(row=>row.errors.length).length;
  const hash = createHmac('sha256',secret).update(JSON.stringify(rows)).digest('hex');
  if (jobId) {
    if (invalid || job.fingerprint!==hash) throw new ImportError('Data or section assignments changed. Preview again.');
    await saveRows(client,s,rows,secret,jobId);
    return {completed:true,count:rows.length,jobId};
  }
  return {completed:false,school:ctx.school,campus:ctx.campus,preview,invalid,
    jobId:invalid?null:await previewJob(client,s,hash,rows.length)};
}
