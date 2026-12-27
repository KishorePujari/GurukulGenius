import {createHash} from 'node:crypto';
import {activationSettings,context,recordInvites,type Client,type Row,type Scope} from '../repositories/people-import.js';
import {registrationBoards} from '../repositories/registration-answers.js';
import {enabled,importContacts} from '../repositories/invitations.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {admissionChannels,createInvite} from './invitations.js';
import {resolveRegistration} from './students-service.js';
import {questions,validateRegistration} from './registration-answers.js';
import {employeePolicy,forEmployee,privateFields} from './employee-registration.js';
import {headers,ImportError} from './import-workbook.js';
import type {TenantAccessProfile} from './tenant-access-service.js';

const base=['identity.admissionNumber','identity.firstName','identity.lastName','academic.courseId','academic.sectionId',
  'academic.rollNumber','parents.father.firstName','parents.father.mobileNumber','parents.mother.firstName','parents.mother.mobileNumber'];

export async function settings(c:Client,s:Scope,a:TenantAccessProfile){
  const info=await activationSettings(c,s);
  if(!info)throw new ImportError('Campus unavailable.');
  const methods=['NONE',...await admissionChannels(c,s,a)];
  const students=s.kind==='students'&&methods.length>1&&a.permissions.includes('invitations.student')&&
    !a.disabledFeatures.has('STUDENT_INVITATIONS')&&await enabled(c,s,true);
  const boards=s.kind==='staff'?[]:(await registrationBoards(c,s.institutionId,s.campusId)).rows.map((b:{id:string;board_name:string})=>({id:b.id,name:b.board_name}));
  return {...info,boards,methods,students,method:methods.includes(info.method)?info.method:'NONE'};
}

export async function plan(c:Client,s:Scope,a:TenantAccessProfile,choice?:string,method='NONE'){
  const info=await settings(c,s,a);
  if(!info.methods.includes(method))throw new ImportError('Invitation method unavailable.');
  const board=choice||(info.boards.length===1?info.boards[0].id:undefined);
  if((board||info.boards.length)&&!info.boards.some((b:{id:string})=>b.id===board))throw new ImportError('Select a board for this campus.');
  const ctx=await context(c,s,[],false);
  if(!ctx||ctx.restricted)throw new ImportError('Check campus and staff requirements.');
  const policy=s.kind==='students'?await resolveRegistration(c,s.institutionId,s.campusId,board):undefined;
  const employee=s.kind==='staff'?await employeePolicy(c,s.institutionId,s.campusId):undefined;
  const employeeExtras=employee?.publishedRevision?employee.rules.filter(f=>f.visible&&!privateFields.has(f.fieldKey)&&!f.proof):[];
  if(policy&&!policy.ok)throw new ImportError('Registration unavailable.');
  const columns=[...headers[s.kind]];
  const lists:Record<number,string[]>={};
  const fields=policy?[...questions(policy,'Application'),...questions(policy,'Admission')]:[];
  const extras=fields.filter(f=>!base.includes(f.fieldKey)&&f.visible&&f.fieldKey!=='identity.studentMobile');
  if(policy){
    lists[3]=[...new Set(ctx.sections.map(x=>x.name))];
    lists[4]=[...new Set(ctx.sections.map(x=>x.label).filter(Boolean))];
    if(!lists[3].length)throw new ImportError('Set up classes for the current academic year first.');
    for(const f of extras){
      if(f.fieldKey==='identity.gender')lists[columns.length]=['MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY'];
      if(f.choices?.length)lists[columns.length]=f.choices;
      if(f.inputType==='boolean')lists[columns.length]=['Yes','No'];
      columns.push((f.label||f.fieldKey)+(f.required?' *':''));
    }
  }else{
    lists[columns.length]=info.roles;
    columns.push('Staff role');
    for(const f of employeeExtras){
      if(f.fieldKey==='employee.gender')lists[columns.length]=['MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY'];
      if(f.choices)lists[columns.length]=f.choices;
      if(f.inputType==='boolean')lists[columns.length]=['Yes','No'];
      columns.push((f.label||f.fieldKey)+(f.required?' *':''));
    }
  }
  const studentPhone=info.students&&!policy?.rules.some(f=>f.fieldKey==='identity.studentMobile'&&(!f.visible||!f.editable));
  if(studentPhone)columns.push('Student mobile');
  const revision=policy?.publishedRevision??employee?.publishedRevision??0;
  const version=createHash('sha256').update(JSON.stringify([s.institutionId,s.campusId,board,revision,fields,columns,lists])).digest('hex');
  const layout={columns,lists,title:[info.school,info.campus,version].join(' / ')};
  return {layout,revision,fields,extras,employeeExtras,employee,policy,board,method,studentPhone,actor:a,roles:info.roles};
}
export type Plan=Awaited<ReturnType<typeof plan>>;
type Recipient={phone:string;role:string;name:string;line:number};
export function prepare(p:Plan,rows:Row[],preview:{errors:string[]}[]){
  const recipients:Recipient[]=[];
  const owners=new Map<string,Recipient>();
  for(const [i,row] of rows.entries()){
    const v=row.values,errors=preview[i].errors;
    function add(phone:string,role:string,name:string){
      if(!phone||!role||!/^\d{10}$/.test(phone))return;
      const prior=owners.get(phone);
      if(prior&&(role!=='PARENT'||prior.role!==role||prior.name.toLowerCase()!==name.toLowerCase())){
        const message='Mobile used by different people. Check the contact.';
        errors.push(message);
        preview[prior.line].errors.push(message);
      }
      const item={phone,role,name,line:i};
      owners.set(phone,item);
      recipients.push(item);
    }
    if(!p.policy){
      if(p.revision){
        const answers=Object.fromEntries(p.employeeExtras.map((f,j)=>[f.fieldKey,v[7+j]||'']));
        if(answers['employee.gender']&&!['MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY'].includes(answers['employee.gender']))
          errors.push('Choose a valid gender.');
        const applicable=forEmployee(p.employee!.rules,v[4].toUpperCase(),v[5].toUpperCase(),v[6].toUpperCase()||(v[4].toUpperCase()==='TEACHING'?'TEACHER':'USER'));
        try{row.registration=validateRegistration(p.revision,applicable,{revision:p.revision,answers});}
        catch(e){errors.push(e instanceof Error?e.message:'Check employee fields.');}
      }
      const teaching=v[4].toUpperCase()==='TEACHING';
      const role=v[6].toUpperCase()||(teaching?'TEACHER':'');
      if(role&&(!p.roles.includes(role)||teaching!==(role==='TEACHER')))errors.push('Choose a role matching the staff category.');
      row.role=role||undefined;
      add(v[3],role,(v[1]+' '+v[2]).trim());
      continue;
    }
    row.board=p.board;
    add(v[7],'PARENT',v[6]);add(v[9],'PARENT',v[8]);
    const mobile=p.studentPhone?v[v.length-1]:'';
    if(mobile){
      if(!/^\d{10}$/.test(mobile))errors.push('Student mobile must have 10 digits.');
      row.studentPhone=mobile;
      add(mobile,'STUDENT',v[1]);
    }
    const fixed:Record<string,string>=Object.fromEntries(base.map((k,j)=>[k,v[j]]));
    fixed['identity.studentMobile']=mobile;
    fixed['academic.boardId']=p.board||'';
    const answers=Object.fromEntries(p.extras.map((f,j)=>[f.fieldKey,v[10+j]]));
    if(answers['identity.gender']&&!['MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY'].includes(answers['identity.gender']))
      errors.push('Choose a gender from the list.');
    try{
      row.registration=validateRegistration(p.revision,p.fields,{revision:p.revision,answers},fixed);
    }catch(e){
      if(!(e instanceof SetupConflict))throw e;
      errors.push(e.message);
    }
  }
  return recipients;
}

export async function review(c:Client,s:Scope,p:Plan,recipients:Recipient[],preview:{errors:string[]}[]){
  const unique=()=>[...new Map(recipients.filter(x=>!preview[x.line].errors.length).map(x=>[x.role+':'+x.phone,x])).values()];
  const items=unique();
  if(!items.length)return {send:[],skip:0};
  const prior=await importContacts(c,s,p.studentPhone,items);
  const skip=new Set<string>();
  for(const r of prior){
    const key=r.role_code+':'+r.phone;
    for(const item of recipients)if(item.phone===r.phone&&item.role===r.role_code&&
      (r.role_code==='STUDENT'||r.name.trim().toLowerCase()!==item.name.toLowerCase()))
      preview[item.line].errors.push('Review the existing '+r.role_code.toLowerCase()+' contact ending '+r.phone.slice(-4)+'.');
    if(r.status!=='Not invited')skip.add(key);
  }
  return {send:p.method==='NONE'?[]:unique().filter(x=>!skip.has(x.role+':'+x.phone)),skip:skip.size};
}

export async function provision(c:Client,s:Scope,p:Plan,id:string,items:Recipient[]){
  const links:NonNullable<Awaited<ReturnType<typeof createInvite>>>[]=[];
  if(items.length){
    const contacts=await importContacts(c,s,p.studentPhone,items);
    if(contacts.length!==items.length)throw new ImportError('Contact eligibility changed. Preview again.');
    for(const contact of contacts){
      if(contact.status!=='Not invited')continue;
      const link=await createInvite(c,s,p.actor,contact,p.method);
      if(link)links.push(link);
    }
    const invited=contacts.filter((x:{status:string})=>x.status==='Not invited').length;
    await recordInvites(c,s,id,p.method,invited);
    return {links,invited};
  }
  return {links,invited:0};
}
