import {z} from 'zod';
import type {Field} from '../repositories/registration-catalogue.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {admissionRequired} from './registration-catalogue.js';
import type {RegistrationType} from '../repositories/registration-design.js';

export function designerAccess(actor:TenantAccessProfile,type:RegistrationType='student'){
  return (actor.roleCode==='SUPER_ADMIN'||actor.isCompanyRole)&&registrationRights(actor,type)==='publish';
}

export function registrationRights(actor:TenantAccessProfile,type:RegistrationType){
  const student=type==='student',prefix=student?'students':'hr';
  if(actor.disabledFeatures.has(student?'STUDENT_MANAGEMENT':'STAFF_MANAGEMENT')||
     (!student&&actor.disabledFeatures.has('HR_SETTINGS')))return null;
  const manage=actor.permissions.includes(prefix+'.manage');
  if(!manage&&!actor.permissions.includes(prefix+'.view'))return null;
  if(actor.isCompanyRole||actor.roleCode==='SUPER_ADMIN')return manage?'publish':null;
  if(actor.roleCode==='CAMPUS_ADMIN'&&manage)return 'propose';
  if(['CAMPUS_ADMIN','PRINCIPAL','CHAIRMAN_FOUNDER','CHAIRMAN'].includes(actor.roleCode))return 'review';
  return null;
}

const key=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.]{1,99}$/);
const label=z.string().trim().min(1).max(90);
const field=z.object({
  audience:z.string().regex(/^(TEACHING|NON_TEACHING|job:(FULL_TIME|PART_TIME|VISITING|INTERN|CONTRACT)|role:[A-Z][A-Z0-9_]{0,59})$/).optional(),
  proof:z.literal(true).optional(),
  fieldKey:key,label:label.optional(),
  mode:z.enum(['inherit','hidden','optional','required']),
  inputType:z.enum(['text','number','date','email','phone','boolean','select']).optional(),
  stage:z.enum(['Application','Admission','Post-admission']).optional(),
  choices:z.array(label).min(2).max(40).optional(),
  when:z.object({key,equals:label}).strict().optional(),
  min:z.number().finite().min(-1e9).max(1e9).optional(),
  max:z.number().finite().min(-1e9).max(1e9).optional()
}).strict();
export const designScope=z.object({
  registrationType:z.enum(['student','employee']).optional(),
  overrideCampusId:z.string().uuid().optional(),institutionId:z.string().uuid().optional()
});
export const designRequest=designScope.extend({
  token:z.string().optional(),
  institutionId:z.string().uuid(),revision:z.number().int().nonnegative(),
  action:z.enum(['preview','draft','publish']),fields:z.array(field).max(250),
  campusId:z.string().uuid().optional(),boardId:z.string().uuid().optional()
}).strict();
export type Design=z.infer<typeof designRequest>['fields'];

// Campus rows are sparse mode overrides. They never replace labels, limits or conditions.
export function campusError(fields:Design,registry:Field[],school:Design){
  const known=new Map(registry.map(f=>[f.fieldKey,f]));
  if(new Set(fields.map(f=>f.fieldKey)).size!==fields.length)return 'Duplicate campus rule.';
  for(const f of fields){
    const base=known.get(f.fieldKey);
    if(!base||Object.keys(f).some(k=>!['fieldKey','mode'].includes(k)))return 'Only standard field requirements can change at campus level.';
    if(f.mode==='required'&&!canRequire(base))return base.label+' cannot be required.';
    const parent=school.find(x=>x.fieldKey===f.fieldKey);
    if(parent&&['required','hidden'].includes(parent.mode)&&f.mode!=='inherit'&&f.mode!==parent.mode)
      return base.label+' is locked by the institution. Reset this override.';
    if(f.mode==='hidden'&&school.some(x=>x.when?.key===f.fieldKey))return 'A condition depends on '+base.label+'.';
  }
}

export function mergeModes(school:Design,overrides:Design){
  const result=new Map(school.map(f=>[f.fieldKey,f]));
  for(const f of overrides){
    const prior=result.get(f.fieldKey);
    if(f.mode==='inherit'||prior?.mode==='required'||prior?.mode==='hidden'||
      (f.mode==='hidden'&&school.some(x=>x.when?.key===f.fieldKey)))continue;
    result.set(f.fieldKey,{...prior,fieldKey:f.fieldKey,mode:f.mode});
  }
  return [...result.values()];
}

export function canRequire(field:Pick<Field,'fieldKey'|'stage'>){
  return field.fieldKey==='employee.aadhaarNumber'||field.stage!=='Reporting' && field.fieldKey!=='documents.birth' &&
    admissionRequired(field.fieldKey,true,true,true);
}

export function designError(fields:Design,registry:Field[]){
  const known=new Map(registry.map(f=>[f.fieldKey,f]));
  const changes=new Map(fields.map(f=>[f.fieldKey,f]));
  if(changes.size!==fields.length)return 'Each field can only appear once.';
  for(const f of fields){
    const base=known.get(f.fieldKey);
    if((f.audience||f.proof)&&!known.has('employee.email'))return 'Employee rules only.';
    if(f.proof&&(base||f.inputType!=='select'||!f.choices?.every(c=>['Received','Verified'].includes(c))))return 'Choose document review statuses.';
    const type=base?.inputType??f.inputType;
    const name=f.label||base?.label||'Custom field';
    if(type==='document'&&(f.when||f.mode==='required'&&f.fieldKey==='documents.birth'))
      return 'Use optional birth proof and unconditional document requests.';
    if(!base){
      if(!/^custom\.[a-z0-9_]{1,60}$/.test(f.fieldKey)||!f.inputType||!f.label||!f.stage||f.mode==='inherit')
        return 'Provide a custom field name, stage and type.';
      if(!f.proof&&/aadhaar|aadhar|apaar|\bpan\b|password|\botp\b/i.test(name))return 'Use approved identifiers only. Do not request passwords or codes.';
    }else if(f.inputType||f.stage||base.sensitive&&f.label){
      return 'Do not change a standard field type, stage or sensitive label.';
    }
    if(f.mode==='required'&&!canRequire(base??{fieldKey:f.fieldKey,stage:f.stage!}))
      return name+' cannot be required for registration.';
    if(type==='select'){
      if(!f.choices||new Set(f.choices.map(v=>v.toLowerCase())).size!==f.choices.length)return name+': supply at least two distinct choices.';
    }else if(f.choices)return name+': only dropdowns can contain choices.';
    if(f.min!==undefined||f.max!==undefined){
      if(!['number','text','phone'].includes(type!) ||
        (type!=='number'&&[f.min,f.max].some(n=>n!==undefined&&(!Number.isInteger(n)||n<0||n>2000)))||
        (f.min!==undefined&&f.max!==undefined&&f.min>f.max)||
        (type!=='number'&&f.max===0))return name+': check the minimum and maximum.';
    }
    if(f.when){
      const parent=changes.get(f.when.key),standard=known.get(f.when.key);
      const kind=standard?.inputType??parent?.inputType;
      if(!kind||parent?.mode==='hidden'||standard?.sensitive||
        (standard&&!standard.regions.includes('IN'))||
        (kind==='boolean'&&!['Yes','No'].includes(f.when.equals))||
        (kind==='select'&&!parent?.choices?.includes(f.when.equals)))return name+': choose a valid controlling field and answer.';
      const seen=new Set([f.fieldKey]);
      let condition:typeof f.when|undefined=f.when;
      while(condition){
        if(seen.has(condition.key))return 'Visibility conditions cannot depend on each other in a loop.';
        seen.add(condition.key);
        condition=changes.get(condition.key)?.when;
      }
    }
  }
}
