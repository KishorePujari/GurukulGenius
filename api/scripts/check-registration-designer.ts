import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import {catalogue} from '../src/repositories/registration-catalogue.js';
import {writeDesign,designFor} from '../src/repositories/registration-design.js';
import {employeeFields,employeePolicy,checkEmployee} from '../src/services/employee-registration.js';
import {registrationRights,campusError} from '../src/services/registration-design.js';
import {saveRows} from '../src/repositories/people-import.js';
import {defaults,saveDefaults} from '../src/repositories/payroll.js';
import {existing} from '../src/repositories/import-reconciliation.js';
import {resolveRegistration} from '../src/services/students-service.js';
import {canRequire,designerAccess,designError,designRequest,type Design} from '../src/services/registration-design.js';

assert(['development','test'].includes(env.NODE_ENV)&&!process.env.DEPLOY_ENV);
const {fields}=await catalogue();
const actor={tenantId:randomUUID(),profileId:randomUUID(),accountId:randomUUID(),roleCode:'SUPER_ADMIN',
  permissions:['students.manage'],disabledFeatures:new Set<string>(),roleCodes:['SUPER_ADMIN'],campusId:null,
  allowedCampusIds:[],isCompanyRole:false,isInstitutionAdminRole:true};
assert(designerAccess(actor));
assert.equal(registrationRights(actor,'employee'),null);
assert.equal(registrationRights({...actor,roleCode:'PRINCIPAL',permissions:['hr.view']},'employee'),'review');
assert.equal(registrationRights({...actor,roleCode:'CAMPUS_ADMIN'},'student'),'propose');
assert.equal(registrationRights({...actor,permissions:['hr.manage']},'employee'),'publish');
for(const roleCode of ['TEACHER','CAMPUS_ADMIN','PARENT'])assert(!designerAccess({...actor,roleCode}));
for(const roleCode of ['COMPANY_CEO','COMPANY_ASSOCIATE']){
  const company={...actor,roleCode,isCompanyRole:true};
  assert(designerAccess(company));
  assert(!designerAccess({...company,permissions:[]}));
  assert(!designerAccess({...company,disabledFeatures:new Set(['STUDENT_MANAGEMENT'])}));
}
assert(!designerAccess({...actor,disabledFeatures:new Set(['STUDENT_MANAGEMENT'])}));
const entry:Design[number]={fieldKey:'custom.stop',label:'Preferred stop',inputType:'text',mode:'required',stage:'Application',
  when:{key:'transport.transportRequired',equals:'Yes'},min:3,max:20};
assert(!designError([entry],fields));
for(const invalid of [{max:1},{when:{key:'custom.stop',equals:'No'}},{when:{key:'unknown',equals:'a'}},
  {inputType:'select' as const,choices:['A','a']}])assert(designError([{...entry,...invalid}],fields));
assert(designError([{fieldKey:'governmentIds.aadhaarNumber',mode:'required'}],fields));
assert(!designRequest.safeParse({institutionId:actor.tenantId,revision:0,fields:[{...entry,script:'unsafe'}],action:'draft'}).success);
const c=await db.connect();
try{
  await c.query('BEGIN');
  const code='QA'+actor.tenantId.slice(0,8);
  await c.query('INSERT INTO institutions(id,code,name) VALUES($1,$2,$2)',[actor.tenantId,code]);
  await c.query("INSERT INTO auth_accounts(id,mobile,password_hash) VALUES ($1,$2,'disabled')",[actor.accountId,'91'+Date.now().toString().slice(-8)]);
  await c.query("INSERT INTO auth_profiles(id,account_id,institution_id,display_name,profile_type) VALUES ($1,$2,$3,'QA','SYSTEM')",
    [actor.profileId,actor.accountId,actor.tenantId]);
  assert(await writeDesign(c,actor,0,[entry],false));
  assert.deepEqual((await designFor(actor.tenantId,c)).published,[]);
  assert(!await writeDesign(c,actor,0,[],true));
  assert(await writeDesign(c,actor,1,[entry],true));
  assert(!await writeDesign(c,actor,1,[],true));
  assert(await writeDesign(c,actor,2,[],false));
  assert.deepEqual((await designFor(actor.tenantId,c)).published,[entry]);
  assert.deepEqual((await designFor(randomUUID(),c)).published,[]);
  const other=randomUUID();
  await c.query('INSERT INTO institutions(id,code,name) VALUES($1,$2,$2)',[other,code+'B']);
  await assert.rejects(writeDesign(c,actor,0,[entry],false,other),/access denied/);
  assert(await writeDesign(c,{...actor,isCompanyRole:true,roleCode:'COMPANY_CEO'},0,[entry],false,other));
  assert.deepEqual((await designFor(other,c)).draft,[entry]);
  assert.equal((await designFor(actor.tenantId,c)).revision,3);
  const branch=randomUUID();
  await c.query("INSERT INTO campuses(id,institution_id,name,code) VALUES ($1,$2,'Main','MAIN')",[branch,actor.tenantId]);
  const scoped={...actor,permissions:['hr.manage'],allowedCampusIds:[branch]};
  const email:Design=[{fieldKey:'employee.email',mode:'required'}];
  assert(campusError([{fieldKey:'employee.email',mode:'hidden'}],employeeFields,email));
  assert(campusError([entry],employeeFields,[]));
  await assert.rejects(writeDesign(c,actor,0,email,true,actor.tenantId,'employee',branch),/Campus access/);
  assert(await writeDesign(c,scoped,0,email,false,actor.tenantId,'employee',branch));
  assert.equal((await employeePolicy(c,actor.tenantId,branch)).publishedRevision,0);
  assert(await writeDesign(c,scoped,1,email,true,actor.tenantId,'employee',branch));
  const emp=await employeePolicy(c,actor.tenantId,branch);
  assert(emp.rules.find(f=>f.fieldKey==='employee.email')?.required);
  assert.equal((await employeePolicy(c,actor.tenantId)).publishedRevision,0);
  assert.equal((await designFor(actor.tenantId,c)).revision,3);
  const raw={revision:emp.publishedRevision,answers:{}};
  await assert.rejects(checkEmployee(c,actor.tenantId,branch,{},raw),/Email is required/);
  await checkEmployee(c,actor.tenantId,branch,{email:'staff@example.org'},raw);
  const scope={institutionId:actor.tenantId,campusId:branch,kind:'staff' as const,accountId:actor.accountId,profileId:actor.profileId};
  const rows=[{line:2,values:['E1','Test','Staff','9100000000','TEACHING','PERMANENT'],registration:{
    ...raw,answers:{'employee.email':'staff@example.org','custom.test':'Example'},labels:{}}}];
  const secret=randomUUID();
  await saveRows(c,scope,rows,secret,randomUUID());
  const match=await existing(c,scope,rows,true,secret);
  assert.equal(match.get(2)?.answers?.['custom.test'],'Example');
  assert.equal(match.get(2)?.answers?.['employee.email'],'staff@example.org');
  const local:Design=[{fieldKey:'academic.previousSchoolName',mode:'required'}];
  const prior=await resolveRegistration(c,actor.tenantId,branch);
  assert(prior.ok);
  assert(await writeDesign(c,{...actor,allowedCampusIds:[branch]},0,local,true,actor.tenantId,'student',branch));
  const changed=await resolveRegistration(c,actor.tenantId,branch);
  const unchanged=await resolveRegistration(c,actor.tenantId,null);
  assert(changed.ok&&unchanged.ok);
  assert(changed.publishedRevision>prior.publishedRevision);
  assert.equal(unchanged.publishedRevision,prior.publishedRevision);
  assert(changed.rules.find(f=>f.fieldKey==='academic.previousSchoolName')?.required);
  assert.equal((await employeePolicy(c,actor.tenantId,branch)).publishedRevision,emp.publishedRevision);
  const proof:Design=[{fieldKey:'custom.doc_degree',label:'Degree',stage:'Admission',mode:'required',
    proof:true,inputType:'select',choices:['Received','Verified'],audience:'TEACHING'},
    {fieldKey:'employee.bankIfsc',mode:'required',audience:'job:VISITING'}];
  assert.equal(designError(proof,employeeFields),undefined);
  assert(designError(proof,fields));
  assert(await writeDesign(c,scoped,0,proof,true,actor.tenantId,'employee'));
  const revision=(await employeePolicy(c,actor.tenantId,branch)).publishedRevision;
  const teaching={staffType:'TEACHING',email:'a@b.org'};
  await assert.rejects(checkEmployee(c,actor.tenantId,branch,teaching,{revision,answers:{}}),/Degree/);
  await checkEmployee(c,actor.tenantId,branch,teaching,{revision,answers:{'custom.doc_degree':'Verified'}});
  await checkEmployee(c,actor.tenantId,branch,{...teaching,staffType:'NON_TEACHING'},{revision,answers:{}});
  await assert.rejects(checkEmployee(c,actor.tenantId,branch,{...teaching,employmentType:'VISITING'},{revision,answers:{}}),/IFSC/);
  const salary={mode:'AUTO_FROM_BASIC',da:12,hra:18,ta:5,pf:10,version:null};
  await saveDefaults(c,actor.tenantId,actor.accountId,salary);
  assert.equal(Number((await defaults(c,actor.tenantId)).da),12);
  assert.equal((await defaults(c,other)).version,null);
  await assert.rejects(saveDefaults(c,actor.tenantId,actor.accountId,salary),/changed/);
  assert.equal((await c.query("SELECT 1 FROM audit_logs WHERE tenant_institution_id=$1 AND actor_profile_id=$2 AND event_code='REGISTRATION_DESIGN_SAVED'",[other,actor.profileId])).rowCount,1);
}finally{await c.query('ROLLBACK');c.release();await db.end();}
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const [width,roleCode] of [[390,'SUPER_ADMIN'],[1366,'SUPER_ADMIN'],[390,'COMPANY_ASSOCIATE'],[1366,'COMPANY_CEO']] as const){
    const page=await browser.newPage({viewport:{width,height:820}});
    page.setDefaultTimeout(5000);
    const errors:string[]=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
    const profile={profileId:actor.profileId,tenantId:actor.tenantId,roleCode};
    const company=roleCode!=='SUPER_ADMIN',school=company?randomUUID():actor.tenantId,campus=randomUUID();
    const institutions=[{id:actor.tenantId,name:'Home'},{id:school,name:'Selected school'}];
    await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({activeProfile:p,token:'test'}),profile);
    let draft:Design|null=null,revision=0;
    await page.route('**/*',r=>{
      const file=new URL(r.request().url()).pathname.slice(1);
      if(['shell.js','config.js','styles.css','registration_designer.html','registration_designer.js','registration_designer.css'].includes(file))
        return r.fulfill({path:resolve('../web',file)});
      const ok=(data:object)=>r.fulfill({json:{ok:true,...data}});
      if(file.endsWith('/bootstrap'))return ok({activeProfile:profile,profiles:[profile],
        snapshot:{...profile,effectivePermissions:['students.manage','hr.manage']}});
      if(!file.endsWith('/field-policy/designer'))return r.abort();
      if(r.request().method()==='GET'){
        const id=new URL(r.request().url()).searchParams.get('institutionId');
        if(company&&!id)return ok({institutions});
        const query=new URL(r.request().url()).searchParams;
        if(query.get('registrationType')==='employee'){
          assert.equal(id,school);
          return ok({fields:employeeFields.map(f=>({...f,canRequire:true})),revision:0,published:[],
            campuses:[{id:campus,name:'Main'}],boards:[],institutionId:school,access:query.has('overrideCampusId')?'propose':'review'});
        }
        assert.equal(id,company?school:null);
        return ok({fields:fields.map(f=>({...f,canRequire:canRequire(f)})),revision,draft,published:[],campuses:[{id:campus,name:'Main'}],boards:[],institutionId:school});
      }
      const body=designRequest.parse(r.request().postDataJSON());
      assert.equal(body.institutionId,school);
      if(body.registrationType==='employee'){
        if(body.action==='draft'){
          assert.equal(body.overrideCampusId,campus);
          assert.deepEqual(body.fields,emailRule);
          return ok({revision:1});
        }
        return ok({template:{title:'Employee registration'},rules:employeeFields.map(f=>({...f,visible:true,required:false}))});
      }
      assert(!designError(body.fields,fields));
      assert.equal(body.revision,revision);
      if(body.action==='preview'&&!body.fields.length)return ok({template:{title:body.campusId?'Karnataka':'India'},
        rules:fields.map(f=>({...f,visible:true,required:false}))});
      if(body.action==='preview')return ok({template:{title:'India'},rules:[
        {...fields.find(f=>f.fieldKey==='transport.transportRequired'),visible:true,editable:true},
        {...body.fields[0],visible:true,required:true,editable:true}
      ]});
      draft=body.fields;
      return ok({revision:++revision});
    });
    await page.goto('https://localhost/registration_designer.html');
    if(company)await page.selectOption('#rdSchool',school);
    else assert(await page.isHidden('#rdCompany'));
    await page.click('#rdGuide summary');
    await page.getByText(/India.*Suggestions/).waitFor();
    await page.selectOption('#rdCampus',campus);
    await page.getByText(/Karnataka.*Suggestions/).waitFor();
    await page.selectOption('#rdCampus',{label:'All campuses'});
    await page.getByText(/India.*Suggestions/).waitFor();
    await page.click('#rdGuide summary');
    assert(await page.locator('input[name^="mode-governmentIds."][value=required]').first().isDisabled());
    await page.click('#rdNew');
    await page.fill('#rdLabel','Preferred stop');
    await page.selectOption('#rdMode','required');
    await page.fill('#rdMin','3');
    await page.selectOption('#rdParent','transport.transportRequired');
    await page.fill('#rdEquals','Yes');
    await page.click('#rdEdit button[type=submit],#rdEdit .rdPrimary');
    const controls=page.locator('input[name="mode-transport.transportRequired"]');
    await controls.locator('..').filter({hasText:'Hidden'}).click();
    await page.locator('#rdStatus').getByText(/Remove the condition/).waitFor();
    assert(await page.locator('input[name="mode-transport.transportRequired"][value=optional]').isChecked());
    await page.locator('input[name="mode-transport.transportRequired"][value=required]').check();
    if(company){
      await page.selectOption('#rdSchool',actor.tenantId);
      await page.click('#rdStay');
      assert.equal(await page.inputValue('#rdSchool'),school);
    }
    await page.click('#rdDraft');
    await page.getByText('Saved draft',{exact:true}).waitFor();
    await page.reload();
    if(company)await page.selectOption('#rdSchool',school);
    await page.getByText('Preferred stop',{exact:true}).waitFor();
    assert(await page.locator('input[name="mode-transport.transportRequired"][value=required]').isChecked());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.click('#rdPreview');
    await page.waitForSelector('#rdInputs select');
    assert(await page.locator('#rdInputs input').isHidden());
    await page.selectOption('#rdInputs select','Yes');
    await page.fill('#rdInputs input','A');
    assert(!await page.locator('#rdSample').evaluate((e:HTMLFormElement)=>e.checkValidity()));
    await page.fill('#rdInputs input','Main');
    await page.click('#rdSample button');
    await page.getByText(/Sample answers passed/).waitFor();
    await page.click('#rdPublish');
    if(company)assert.equal(await page.textContent('#rdTarget'),'Students / Selected school / All campuses');
    await page.click('#rdAccept');
    await page.getByText('Published version 2').waitFor();
    const emailRule=[{fieldKey:'employee.email',mode:'required'}];
    await page.selectOption('#rdKind','employee');
    await page.waitForSelector('input[name="mode-employee.email"]:disabled',{state:'attached'});
    assert(await page.isHidden('#rdDraft'));
    await page.selectOption('#rdScope',campus);
    await page.locator('input[name="mode-employee.email"][value=required]').check();
    assert(await page.isHidden('#rdPublish'));
    await page.click('#rdDraft');
    await page.getByText('Saved draft',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Designer validation, database isolation, draft publication, conflict and browser previews passed.');
}finally{await browser.close();}
