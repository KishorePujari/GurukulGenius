import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import type {Client} from '../repositories/people-import.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/governance.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {evidence} from './accounting.js';
import {featureEnabled} from './feature-policy.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const scope=z.object({institutionId:uuid,campusId:uuid.nullish().transform(v=>v??null)});
const record=z.object({id:uuid});
const fields=z.object({owner:uuid,due:z.string().date().refine(d=>d>='1900-01-01'),notes:z.string().trim().max(2000).default(''),file:z.unknown().optional()});
const create=fields.extend({kind:z.enum(['Requirement','Affiliation','Statutory document','Inspection']),
  title:z.string().trim().min(2).max(140),authority:z.string().trim().min(2).max(140)});
const update=fields.extend({id:uuid,revision:z.number().int().positive(),action:z.enum(['Update','Submit','Renew','Findings','Close'])});
const action=z.enum(['schools','options','list','detail','file','create','update']);
const central=['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN'];
function deny():never{throw new AccessDenied('Governance access unavailable for this scope.');}
export function rights(a:Actor,feature:'GOVERNANCE'|'ACCREDITATION'='GOVERNANCE'){
  const module=feature.toLowerCase();
  const institution=central.includes(a.roleCode);
  if((!institution&&!['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(a.roleCode))||
    !a.permissions.includes(module+'.view')||a.disabledFeatures.has(feature))deny();
  return {institution,manage:a.permissions.includes(module+'.manage')};
}
export function transition(kind:string,state:string,previous:string,v:z.infer<typeof update>){
  if(state==='Closed')throw new SetupConflict('This record is closed.');
  if(v.action!=='Update'&&!v.notes)throw new SetupConflict('Add a note explaining this decision.');
  if(v.action==='Findings'&&kind!=='Inspection')throw new SetupConflict('Findings require an inspection.');
  if(v.action==='Submit'&&(kind==='Inspection'||state==='Submitted'))throw new SetupConflict('Submission unavailable.');
  if(v.action==='Renew'&&(kind==='Inspection'||v.due<=previous))throw new SetupConflict('Renewals need a later deadline.');
  if(v.action!=='Renew'&&v.action!=='Findings'&&previous!==v.due)
    throw new SetupConflict('Use renewal or inspection findings to set a new deadline.');
  return {Update:state,Findings:'Corrective action',Submit:'Submitted',Renew:'Open',Close:'Closed'}[v.action];
}
export function secret(){
  const key=process.env.GOVERNANCE_DOCUMENT_SECRET||'';
  if(key.length<32)throw new SetupConflict('Configure GOVERNANCE_DOCUMENT_SECRET (at least 32 characters) for evidence.');
  return key;
}
export async function options(c:Client,a:Actor,id:string,feature:'GOVERNANCE'|'ACCREDITATION'='GOVERNANCE'){
  const access=rights(a,feature);
  if(a.tenantId!==id&&!a.isCompanyRole)deny();
  const {campuses}:{campuses:{id:string;name:string}[]}=await school.options(id,a,undefined,c);
  const flags:{scope_type:string;scope_ref_id:string|null;is_enabled:boolean}[]=await repo.switches(c,id,feature);
  const flag=(type:string,ref:string|null)=>flags.find(f=>f.scope_type===type&&f.scope_ref_id===ref)?.is_enabled;
  const enabled=(cp:string|null)=>featureEnabled(flag('PRODUCT',null),flag('INSTITUTION',id),flag('CAMPUS',cp));
  const scopes:{id:string|null;name:string}[]=campuses.filter(r=>enabled(r.id)).map(r=>({id:r.id,name:r.name}));
  if(access.institution&&enabled(null))scopes.unshift({id:null,name:'Institution-wide'});
  return {...access,scopes};
}
export async function allowed(c:Client,a:Actor,s:repo.Scope){
  const access=await options(c,a,s.institutionId);
  if(!access.scopes.some(r=>r.id===s.campusId))deny();
  return access;
}
export async function perform(c:Client,a:Actor,s:repo.Scope,op:string,body:unknown){
  const {manage}=await allowed(c,a,s);
  if(op==='list'){
    const v=z.object({page:z.number().int().min(1).max(100000).default(1),month:z.string().regex(/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/).optional()}).parse(body);
    return {manage,owners:manage?await repo.owners(c,s):[],...await repo.list(c,s,v.page,v.month)};
  }
  if(op==='detail'){
    const {id}=record.parse(body);
    const item=await repo.get(c,s,id);
    if(!item)deny();
    return {item,history:await repo.history(c,s,id)};
  }
  if(!manage)deny();
  if(op==='file'){
    const {id}=record.parse(body);
    const row=await repo.file(c,s,id,secret());
    if(!row)deny();
    await repo.audit(c,s,a,'Download',id);
    return {mime:row.mime,content:row.bytes.toString('base64')};
  }
  const v=op==='create'?create.parse(body):update.parse(body);
  if(!(await repo.owners(c,s)).some((p:{id:string})=>p.id===v.owner))throw new SetupConflict('Choose an active responsible profile in this scope.');
  const attachment=v.file?{...evidence(v.file),key:secret()}:undefined;
  if('kind' in v)return repo.save(c,s,a,v,'Create','Open',v.notes,attachment);
  const current=await repo.get(c,s,v.id,true);
  if(!current)deny();
  if(current.revision!==v.revision)throw new SetupConflict('Record changed. Refresh before saving.');
  const state=transition(current.kind,current.state,current.due,v);
  return repo.save(c,s,a,{...current,owner:v.owner,due:v.due},v.action,state,v.notes,attachment,v.id);
}
export async function governance(token:string,raw:string,body:unknown,receipt?:Receipt){
  const op=action.parse(raw);
  const s=op==='schools'?undefined:scope.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:s?.institutionId,targetCampusId:s?.campusId??undefined});
  if(!auth.ok)deny();
  const a=auth.access;
  rights(a);
  const schools=await school.schools(a);
  if(!s)return {schools};
  if(!schools.some((r:{id:string})=>r.id===s.institutionId))deny();
  if(receipt&&(receipt.institutionId!==s.institutionId||receipt.campusId!==s.campusId||
    !['create','update'].includes(op)))deny();
  return workflowTransaction(receipt,a,c=>op==='options'?options(c,a,s.institutionId):perform(c,a,s,op,body));
}
