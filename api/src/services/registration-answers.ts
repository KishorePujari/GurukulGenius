import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import type {Submission} from '../repositories/registration-answers.js';
import type {resolveRegistration} from './students-service.js';

export type Policy=Extract<Awaited<ReturnType<typeof resolveRegistration>>,{ok:true}>;
type Rule=Policy['rules'][number];
export const applicationKeys:Record<string,string>={
  'identity.firstName':'first','identity.lastName':'last','identity.dateOfBirth':'dob',
  'identity.gender':'gender','academic.previousSchoolName':'previous'
};
const core=new Set(['identity.firstName','identity.dateOfBirth','academic.courseId']);
const proofs=['birth','guardian','school'];
export function documents(p:Policy,previous?:string){
  if(!p.publishedRevision)return proofs;
  return proofs.filter(kind=>{
    const rule=p.rules.find(f=>f.fieldKey==='documents.'+kind);
    return rule?.visible && (kind!=='school'||previous===undefined||!!previous||rule.required);
  });
}
export function proofPlan(p:Policy,previous:string){
  const requested=documents(p,previous);
  return {documents:requested,requiredDocuments:requested.filter(k=>p.publishedRevision?
    p.rules.some(f=>f.fieldKey==='documents.'+k&&f.required):k!=='school'||!!previous)};
}
export function questions(p:Policy,stage:'Application'|'Admission'){
  if(!p.publishedRevision)return [];
  // Only expose question metadata, never internal policy, defaults or private records.
  return p.rules.filter(f=>f.stage===stage&&f.inputType!=='document'&&f.fieldKey!=='academic.courseId'&&
    (f.fieldKey in applicationKeys || (f.visible&&f.editable&&
      (f.fieldKey.startsWith('custom.')||((!f.sensitive||stage==='Application'&&f.inputType==='phone')&&f.inputType!=='reference'&&(f.configured||f.required))))))
    .map(({fieldKey,label,inputType,choices,when,min,max,required,visible})=>({
      fieldKey,label,inputType,choices,when,min,max,required:required||core.has(fieldKey),
      visible:visible||core.has(fieldKey),binding:applicationKeys[fieldKey]
    }));
}

export function value(v:unknown){
  if(typeof v==='boolean')return v?'Yes':'No';
  if(typeof v==='number'||typeof v==='string')return String(v).trim();
  if(Array.isArray(v))return v.join(', ').trim();
  return '';
}
type Question=Pick<Rule,'fieldKey'|'label'|'inputType'|'choices'|'when'|'min'|'max'|'required'|'visible'>;
export function validateRegistration(revision:number,fields:Question[],raw:unknown,existing:Record<string,string>={}):Submission|undefined{
  if(!revision)return;
  const input=z.object({revision:z.number().int(),answers:z.record(z.string().max(2000))}).strict().safeParse(raw);
  if(!input.success||input.data.revision!==revision)throw new SetupConflict('The school form changed. Reload and review your answers.');
  const records=new Map(fields.map(f=>[f.fieldKey,f]));
  const answers:Record<string,string>={},labels:Record<string,string>={};
  const posted=input.data.answers;
  for(const k of Object.keys(posted))if(!records.has(k)||Object.hasOwn(existing,k))throw new SetupConflict('Unexpected registration field.');
  const read=(k:string)=>value(existing[k]??posted[k]);
  function active(k:string):boolean{
    const f=records.get(k);
    if(!f)return Object.hasOwn(existing,k);
    return f.visible&&(!f.when||(active(f.when.key)&&read(f.when.key)===f.when.equals));
  }
  for(const f of fields){
    const k=f.fieldKey,v=read(k);
    if(!active(k)){
      if(v)throw new SetupConflict('Clear the hidden field: '+f.label);
      continue;
    }
    if(!v){
      if(f.required)throw new SetupConflict(f.label+' is required.');
      continue;
    }
    const n=f.inputType==='number'?Number(v):v.length;
    if(!Number.isFinite(n)||f.min!=null&&n<f.min||f.max!=null&&n>f.max||
      f.choices&&!f.choices.includes(v)||f.inputType==='boolean'&&!['Yes','No'].includes(v)||
      f.inputType==='date'&&!z.string().date().safeParse(v).success||
      f.inputType==='phone'&&!/^\d{7,15}$/.test(v)||f.inputType==='email'&&!z.string().email().safeParse(v).success)
      throw new SetupConflict('Check '+f.label+'.');
    if(!Object.hasOwn(existing,k)){answers[k]=v;labels[k]=f.label||k;}
  }
  return {revision,answers,labels};
}

export function applicationAnswers(policy:Policy,body:unknown,contact:object,form:object){
  const values:Record<string,unknown>={...contact,...form};
  const existing=Object.fromEntries(Object.entries(applicationKeys).map(([k,b])=>[k,value(values[b])]));
  if(existing['identity.gender']==='PREFER_NOT_TO_SAY')existing['identity.gender']='';
  return validateRegistration(policy.publishedRevision,questions(policy,'Application'),(body as {registration?:unknown}).registration,existing);
}
