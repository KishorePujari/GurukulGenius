import {z} from 'zod';
import type {Field} from '../repositories/registration-catalogue.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {admissionRequired} from './registration-catalogue.js';

export function designerAccess(actor:TenantAccessProfile){
  return (actor.roleCode==='SUPER_ADMIN'||actor.isCompanyRole) && actor.permissions.includes('students.manage')
    && !actor.disabledFeatures.has('STUDENT_MANAGEMENT');
}

const key=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.]{1,99}$/);
const label=z.string().trim().min(1).max(90);
const field=z.object({
  fieldKey:key,label:label.optional(),
  mode:z.enum(['inherit','hidden','optional','required']),
  inputType:z.enum(['text','number','date','email','phone','boolean','select']).optional(),
  stage:z.enum(['Application','Admission','Post-admission']).optional(),
  choices:z.array(label).min(2).max(40).optional(),
  when:z.object({key,equals:label}).strict().optional(),
  min:z.number().finite().min(-1e9).max(1e9).optional(),
  max:z.number().finite().min(-1e9).max(1e9).optional()
}).strict();
export const designRequest=z.object({
  token:z.string().optional(),
  institutionId:z.string().uuid(),revision:z.number().int().nonnegative(),
  action:z.enum(['preview','draft','publish']),fields:z.array(field).max(250),
  campusId:z.string().uuid().optional(),boardId:z.string().uuid().optional()
}).strict();
export type Design=z.infer<typeof designRequest>['fields'];

export function canRequire(field:Pick<Field,'fieldKey'|'stage'>){
  return field.stage!=='Reporting' && field.fieldKey!=='documents.birth' &&
    admissionRequired(field.fieldKey,true,true,true);
}

export function designError(fields:Design,registry:Field[]){
  const known=new Map(registry.map(f=>[f.fieldKey,f]));
  const changes=new Map(fields.map(f=>[f.fieldKey,f]));
  if(changes.size!==fields.length)return 'Each field can only appear once.';
  for(const f of fields){
    const base=known.get(f.fieldKey);
    const type=base?.inputType??f.inputType;
    const name=f.label||base?.label||'Custom field';
    if(type==='document'&&(f.when||f.mode==='required'&&f.fieldKey==='documents.birth'))
      return 'Use optional birth proof and unconditional document requests.';
    if(!base){
      if(!/^custom\.[a-z0-9_]{1,60}$/.test(f.fieldKey)||!f.inputType||!f.label||!f.stage||f.mode==='inherit')
        return 'Provide a custom field name, stage and type.';
      if(/aadhaar|aadhar|apaar|\bpan\b|password|\botp\b/i.test(name))return 'Use approved identifiers only. Do not request passwords or codes.';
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
