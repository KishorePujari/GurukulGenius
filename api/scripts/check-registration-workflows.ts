import assert from 'node:assert/strict';
import {randomUUID,randomBytes,randomInt} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import {provision,SetupConflict} from '../src/repositories/onboarding.js';
import {starters,schoolSchema} from '../src/services/onboarding.js';
import {writeDesign} from '../src/repositories/registration-design.js';
import {publish} from '../src/repositories/admission-portal.js';
import {sections,request} from '../src/repositories/enrollment.js';
import {guest,intakePolicy} from '../src/services/admission-portal.js';
import {execute} from '../src/services/enrollment.js';

assert(['development','test'].includes(env.NODE_ENV)&&!process.env.DEPLOY_ENV);
const c=await db.connect();
const digest=()=>randomBytes(32).toString('hex');
try{
  await c.query('BEGIN');
  const actor=(await c.query('SELECT account_id AS "accountId",id AS "profileId",institution_id AS "tenantId" FROM auth_profiles LIMIT 1')).rows[0];
  const requestId=randomUUID();
  const school=schoolSchema.parse({requestId,name:'Test '+requestId,shortName:'Test',address:'Main Road',
    city:'Test',state:'Karnataka',pin:'560001',adminName:'Test Admin',mobile:'9'+randomInt(100000000,999999999),
    template:'PRIMARY',classes:Array.from({length:5},(_,i)=>({name:'Class '+(i+1),sections:[{code:'A'}]})),startDate:'2026-04-01',endDate:'2027-03-31',daily:true,
    boardId:(await c.query('SELECT id FROM product_boards WHERE is_active LIMIT 1')).rows[0]?.id});
  const {job}=await provision(c,actor,school,starters[1],'T'+requestId.slice(0,8),null,digest());
  const s={institutionId:job.institutionId,campusId:(await c.query('SELECT id FROM campuses WHERE institution_id=$1',[job.institutionId])).rows[0].id};
  // Exercise the portal in an unrestricted fixture, not the pilot's core-only plan.
  await c.query('UPDATE institutions SET core_defaults=false WHERE id=$1',[s.institutionId]);
  const t=(await sections(c,s)).find(row=>row.current)!;
  const scope={...s,portal:(await publish(c,s,t.id,true,0,null)).id};
  assert(await writeDesign(c,{...actor,tenantId:s.institutionId},0,[
    {fieldKey:'custom.music',mode:'required',stage:'Application',label:'Music club',inputType:'boolean'},
    {fieldKey:'custom.instrument',mode:'required',stage:'Application',label:'Instrument',inputType:'text',min:2,
      when:{key:'custom.music',equals:'Yes'}},
    {fieldKey:'custom.house',mode:'required',stage:'Admission',label:'House',inputType:'text'},
    {fieldKey:'documents.guardian',mode:'required'},{fieldKey:'documents.birth',mode:'hidden'}
  ],true));
  const info=await guest(c,'info',scope);
  assert(info.fields?.some(f=>f.fieldKey==='custom.music'));
  assert(!info.fields.some(f=>f.fieldKey==='custom.house'));
  await assert.rejects(guest(c,'info',{...scope,campusId:randomUUID()}),SetupConflict);
  const body={...scope,key:digest(),first:'Test',last:'',parent:'Parent',mobile:'9000000001',relation:'Mother',
    dob:'2019-01-01',gender:'OTHER',previous:'',declared:true,amount:0};
  await guest(c,'save',body);
  const revision=info.revision;
  for(const answers of [{},{'custom.music':'Yes'},{'custom.music':'No','custom.instrument':'Flute'},
    {'custom.music':'No','custom.house':'Red'}]){
    await assert.rejects(guest(c,'resume',{...body,registration:{revision,answers}}),SetupConflict);
  }
  const answers={'custom.music':'Yes','custom.instrument':'Flute'};
  await assert.rejects(guest(c,'resume',{...body,registration:{revision:0,answers}}),SetupConflict);
  await guest(c,'resume',{...body,registration:{revision,answers}});
  const status=await guest(c,'status',body);
  assert.deepEqual(status.documents,['guardian']);
  assert.deepEqual(status.requiredDocuments,['guardian']);
  assert(!JSON.stringify(status).includes('Flute'));
  assert.deepEqual((await request(c,s,status.id,true)).form.registration.answers,answers);
  const image=Buffer.from([255,216,255,...Array(32).fill(1),255,217]).toString('base64');
  await assert.rejects(guest(c,'upload',{...body,kind:'birth',image}),SetupConflict);
  await guest(c,'upload',{...body,kind:'guardian',image});
  assert.deepEqual((await guest(c,'status',body)).files,['guardian']);
  const admin={...actor,tenantId:s.institutionId,roleCode:'SUPER_ADMIN',disabledFeatures:new Set(),
    permissions:['admissions.manage','admissions.approve'],allowedCampusIds:[s.campusId]};
  const act=async(action:Parameters<typeof execute>[3],input:object={})=>{
    const {version}=await request(c,s,status.id,false);
    return execute(c,admin,{...s,mode:'admissions'},action,{id:status.id,version,...input});
  };
  await act('exempt',{reason:'Direct admission'});
  await act('reserve');
  const proof={birth:'Not required',guardian:'Not required',school:'Not required',confirmed:true,mobile:body.mobile};
  await assert.rejects(act('verify',proof),SetupConflict);
  await act('verify',{...proof,guardian:'Verified'});
  await act('offer',{days:3});
  await guest(c,'accept',body);
  const placement={plan:'Test',roll:'QA01'};
  await assert.rejects(act('approve',{...placement,registration:{revision,answers:{}}}),/House/);
  const staff={'custom.house':'Red'};
  await act('approve',{...placement,registration:{revision,answers:staff}});
  const stored=await c.query('SELECT pgp_sym_decrypt(answers_cipher,$3)::jsonb AS entry FROM student_registration_answers WHERE institution_id=$1 AND campus_id=$2',
    [s.institutionId,s.campusId,env.STUDENT_PII_SECRET]);
  assert.deepEqual(stored.rows[0].entry.answers,{...answers,...staff});
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:390,height:810}});
    page.setDefaultTimeout(4000);
    await page.route('**/*',r=>{
      const file=new URL(r.request().url()).pathname.slice(1);
      if(file.endsWith('/info'))return r.fulfill({json:{ok:true,...info}});
      if(/^(apply\.(js|html|css)|registration-fields\.js|public-theme\.(js|css))$/.test(file))return r.fulfill({path:resolve('../web',file)});
      return r.abort();
    });
    await page.goto('https://school.test/apply.html');
    await page.getByLabel('Music club').selectOption('Yes');
    assert(await page.getByLabel('Instrument').isVisible());
    await page.getByLabel('Instrument').fill('Flute');
    await page.getByLabel('Music club').selectOption('No');
    assert(await page.getByLabel('Instrument').isHidden());
    assert.equal(await page.getByLabel('Instrument').inputValue(),'');
    const policy=await intakePolicy(c,s);
    const profile={tenantId:s.institutionId,profileId:actor.profileId,roleCode:'SUPER_ADMIN',campusId:s.campusId};
    const errors:string[]=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({activeProfile:p,token:'test'}),profile);
    await page.route('**/*',r=>{
      const file=new URL(r.request().url()).pathname.slice(1);
      if(/^(students\.(html|js)|styles\.css|people_import\.css|(?:people_import|registration-fields|config|shell|offline-work|session-sync)\.js)$/.test(file))
        return r.fulfill({path:resolve('../web',file)});
      const ok=(data:object)=>r.fulfill({json:{ok:true,...data}});
      if(file.endsWith('/bootstrap'))return ok({activeProfile:profile,profiles:[profile],snapshot:{...profile,effectivePermissions:['students.manage','students.view']}});
      if(file.endsWith('/students/lookups'))return ok({canManage:true,institutions:[{id:s.institutionId,name:'School'}],
        campuses:[{id:s.campusId,name:'Main'}],courses:[{id:t.courseId,name:t.course}]});
      if(file.endsWith('/students/list'))return ok({canManage:true,rows:[]});
      if(file.endsWith('/field-policy/effective'))return ok(policy);
      return r.abort();
    });
    await page.goto('https://school.test/students.html');
    await page.click('#openStudentCreateBtn');
    await page.locator('#registrationExtra select').first().waitFor({state:'attached'});
    await page.click('#studentStep8Btn');
    await page.getByLabel('Music club').selectOption('Yes');
    assert(await page.getByLabel('Instrument').isVisible());
    assert(await page.getByLabel('House',{exact:false}).first().isVisible());
    assert.equal(await page.inputValue('#stuSensitiveConsentInput'),'');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
  console.log('Registration, campus isolation, resume, encrypted application, proof list and mobile conditions passed.');
}finally{await c.query('ROLLBACK');c.release();await db.end();}
