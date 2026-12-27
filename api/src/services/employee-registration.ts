import {designFor} from '../repositories/registration-design.js';
import {mergeModes,type Design} from './registration-design.js';
import {validateRegistration} from './registration-answers.js';
import type {Client} from '../repositories/people-import.js';
import type {Field} from '../repositories/registration-catalogue.js';

const definitions=[
  ['dateOfBirth','Date of birth','date'],
  ['gender','Gender','text'],
  ['email','Email','email'],
  ['joiningDate','Joining date','date'],
  ['addressLine1','Address line 1','text'],
  ['city','City','text'],
  ['emergencyContactName','Emergency contact name','text'],
  ['emergencyContactMobile','Emergency contact mobile','phone'],
  ['panNumber','PAN','text'],['aadhaarNumber','Aadhaar','text'],
  ['profilePhotoUrl','Profile photo','text'],['bankAccountName','Account holder','text'],
  ['bankAccountNumber','Bank account number','text'],['bankIfsc','IFSC','text']
];
export const employeeFields:Field[]=definitions.map(([key,label,inputType])=>({
  fieldKey:'employee.'+key,label,inputType,stage:'Admission',sensitive:true,regions:['IN'],overrides:{},recommendation:'Optional'
}));

employeeFields.push({...employeeFields[0],fieldKey:'employee.bloodGroup',label:'Blood group',inputType:'text'});

export function forEmployee<T extends {audience?:string;visible:boolean}>(rules:T[],category:string,employment:string,role:string){
  const groups=[category,'job:'+(employment==='PERMANENT'?'FULL_TIME':employment),'role:'+role];
  return rules.map(f=>({...f,visible:f.visible&&(!f.audience||groups.includes(f.audience))}));
}
export const privateFields=new Set(['panNumber','aadhaarNumber','profilePhotoUrl','bankAccountName','bankAccountNumber','bankIfsc'].map(k=>'employee.'+k));

export async function employeePolicy(client:Client,id:string,campus?:string|null,preview?:Design,campusPreview=false){
  const school=await designFor(id,client,'employee');
  const local=campus?await designFor(id,client,'employee',campus):null;
  const design=mergeModes(preview&&!campusPreview?preview:school.published,
    preview&&campusPreview?preview:local?.published??[]);
  const changes=new Map(design.map(f=>[f.fieldKey,f]));
  const rules=employeeFields.map(field=>{
    const locked=false;
    const change=changes.get(field.fieldKey);
    return {...field,...change,locked,visible:change?.mode!=='hidden',
      required:change?.mode==='required',editable:true};
  });
  const extra=design.filter(f=>f.fieldKey.startsWith('custom.')).map(f=>({...f,visible:f.mode!=='hidden',
    required:f.mode==='required',editable:true,locked:false}));
  return {initial:{} as Record<string,string>,ok:true,template:{title:'Employee registration'},rules:[...rules,...extra],publishedRevision:Math.max(school.stamp,local?.stamp??0)};
}

export async function checkEmployee(client:Client,id:string,campus:string|null,input:Record<string,unknown>,raw:unknown,prior?:Record<string,string>){
  const policy=await employeePolicy(client,id,campus);
  const existing=Object.fromEntries(definitions.map(([key])=>['employee.'+key,String(input[key]??'')]));
  const rules=forEmployee(policy.rules,String(input.staffType),String(input.employmentType||'').toUpperCase(),String(input.roleCode));
  for(const key of ['panNumber','aadhaarNumber','bankAccountNumber','profilePhotoUrl']){
    if(rules.find(f=>f.fieldKey==='employee.'+key)?.visible&&!existing['employee.'+key])existing['employee.'+key]=prior?.[key]||'';
  }
  return validateRegistration(policy.publishedRevision,rules,raw,existing);
}
