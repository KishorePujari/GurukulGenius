import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import {db} from '../src/db.js';
import {app} from '../src/server.js';
import {provision,claim,transaction} from '../src/repositories/onboarding.js';
import {schoolSchema,starters} from '../src/services/onboarding.js';
import {sections} from '../src/repositories/enrollment.js';
import {create} from '../src/repositories/fees.js';
import {stopInboxSignals} from '../src/services/inbox-events.js';

const fixture=process.env.RELEASE_FIXTURE;
assert(fixture&&/^\/tmp\/gg-ci-\w+$/.test(fixture)&&process.env.NODE_ENV==='test'&&!process.env.DEPLOY_ENV);
assert.equal((await db.query('SHOW data_directory')).rows[0].data_directory.replace(/^\/private/,'').replace(/\/$/,''),fixture+'/data');
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const address=server.address();
assert(address&&typeof address==='object');
const origin='http://127.0.0.1:'+address.port;
const network=globalThis.fetch;
let token='',creates=0;
const link={id:'plink_fixture',amount:25000,amount_paid:0,currency:'INR',reference_id:'',status:'created',
  short_url:'https://rzp.io/fixture',payments:[] as {status:string;payment_id:string}[]};
globalThis.fetch=async(input,init)=>{
  const url=new URL(input instanceof Request?input.url:String(input));
  if(url.origin===origin)return network(input,init);
  assert.equal(url.origin,'https://api.razorpay.com');
  if(init?.method==='POST'){
    const body=JSON.parse(String(init.body));
    assert.equal(body.amount,link.amount);
    link.reference_id=body.reference_id;
    creates++;
  }else if(url.search)return Response.json({payment_links:[]});
  return Response.json(link);
};
async function post(path:string,data:object,status=200){
  const response=await fetch(origin+'/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',
    ...token&&!path.startsWith('public-')?{Authorization:'Bearer '+token}:{}},body:JSON.stringify(data)});
  const result=await response.json();
  assert.equal(response.status,status,path+' '+response.status+' '+(result.error||''));
  return result;
}
try{
  const actor={accountId:randomUUID(),profileId:randomUUID(),tenantId:randomUUID(),campusId:null};
  const mobile='9100000101',password=randomUUID(),digest=randomUUID().replaceAll('-','').repeat(2);
  const boardId=randomUUID(),other=randomUUID();
  const s=await transaction(async c=>{
    await c.query("INSERT INTO institutions(id,code,name) VALUES($1,'HQ','HQ')",[actor.tenantId]);
    await c.query("INSERT INTO auth_accounts(id,mobile,password_hash) VALUES ($1,'9100000100','disabled')",[actor.accountId]);
    await c.query("INSERT INTO auth_profiles(id,account_id,institution_id,display_name,profile_type) VALUES ($1,$2,$3,'QA','SYSTEM')",
      [actor.profileId,actor.accountId,actor.tenantId]);
    await c.query("INSERT INTO product_boards(id,board_code,board_name) VALUES ($1,'QA1','QA One'),($2,'QA2','QA Two')",[boardId,other]);
    const school=schoolSchema.parse({requestId:randomUUID(),name:'Sample School',shortName:'Sample',address:'Main Road',
      city:'Test',state:'Karnataka',pin:'560001',adminName:'Test Admin',mobile,template:'PRIMARY',classes:[{name:'Nursery',sections:[]},{name:'Class 2',sections:[{code:'A'}]}],
      startDate:'2026-04-01',endDate:'2027-03-31',daily:true,boardId});
    const {job}=await provision(c,actor,school,starters[1],'QATEST',null,digest);
    const id=job.institutionId;
    await c.query('UPDATE institutions SET core_defaults=false WHERE id=$1',[id]);
    await c.query('INSERT INTO institution_enabled_boards(institution_id,board_id,is_enabled) VALUES($1,$2,true)',[id,other]);
    await c.query('INSERT INTO campus_enabled_boards(institution_id,campus_id,board_id) SELECT $1,id,$2 FROM campuses WHERE institution_id=$1',[id,other]);
    await c.query("INSERT INTO student_field_policy_board(institution_id,board_id,field_key,required_override) VALUES($1,$2,'identity.middleName',true)",[id,boardId]);
    await claim(c,digest,mobile,password,false,'DEMO');
    return {institutionId:id,campusId:(await c.query('SELECT id FROM campuses WHERE institution_id=$1',[id])).rows[0].id};
  });
  const login=await post('auth/login',{mobile,password});
  token=login.token;
  assert(token);
  const {revision}=await post('students/field-policy/designer',{institutionId:s.institutionId,revision:0,action:'publish',
    fields:[{fieldKey:'custom.hobby',inputType:'text',stage:'Application',mode:'required',label:'Favourite activity'}]});
  const {t,section,plan}=await transaction(async c=>{
    const targets=(await sections(c,s,true)).filter(row=>row.current);
    assert.equal(targets.length,2);
    const t=targets.find(row=>row.classOnly)!;
    const section=targets.find(row=>!row.classOnly)!;
    return {t,section,plan:await create(c,{...s,yearId:t.year},login.activeProfile.profileId,'Tuition','2027-01-01',[{name:'Tuition',amount:500000}])};
  });
  const staff=(op:string,data:object,status=200)=>post('enrollment/'+op,{...s,mode:'admissions',...data},status);
  const config={section:t.id,plan,amount:25000,open:true,boardId};
  await staff('capacity',{section:t.id,seats:1});
  await staff('publish',{...config,section:section.offering,amount:0},409);
  await staff('publish',{...config,boardId:randomUUID()},409);
  await staff('publish',config,409);
  process.env.FEE_RAZORPAY_SCHOOLS=JSON.stringify({[s.institutionId]:{key:'rzp_live_fixture',allowLive:true,secret:randomUUID(),webhook:randomUUID()}});
  const {id:portal}=await staff('publish',config);
  let key=randomUUID().replaceAll('-','').repeat(2);
  const guest=(op:string,data:object={},status=200)=>post('public-admissions/'+op,{...s,portal,key,...data},status);
  const form={first:'Sample',last:'Student',parent:'Guardian',relation:'Mother',mobile:'9100000102',gender:'OTHER',
    dob:'2019-01-01',previous:'',declared:true,boardId,amount:25000,registration:{revision,answers:{'custom.hobby':'Art','identity.middleName':'Middle'}}};
  await guest('apply',{...form,amount:1},409);
  await guest('apply',{...form,registration:{revision,answers:{'custom.hobby':'Art'}}},409);
  await guest('apply',{...form,boardId:other},409);
  const mobileBrowser=await chromium.launch({channel:'chrome'});
  try{
    const page=await mobileBrowser.newPage({viewport:{width:390,height:820}});
    page.setDefaultTimeout(6000);
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+'/apply.html?'+new URLSearchParams({...s,portal}));
    await page.locator('#applicationFields input').first().waitFor({state:'visible'});
    for(const name of ['first','last','dob','parent','mobile'] as const)
      await page.fill('#apply [name='+name+']',form[name]);
    await page.getByLabel('Middle name').fill('Middle');
    await page.getByLabel('Favourite activity').fill('Art');
    await page.check('#apply input[type=checkbox]');
    await page.getByRole('button',{name:'Submit application'}).click();
    await page.click('#pay');
    await page.locator('#summary a').waitFor();
    assert.equal(await page.locator('#summary a').getAttribute('href'),link.short_url);
    key=new URL(page.url()).hash.slice(1);
    assert.equal(key.length,64);
  }finally{await mobileBrowser.close();}
  await staff('publish',{...config,boardId:other,amount:0,plan:null});
  const {id,amount}=await guest('status');
  assert.equal(amount,25000);
  const changed=await guest('info');
  assert.equal(changed.boardId,other);
  assert.equal(changed.section,[t.term,t.course].join(' / '));
  assert(!changed.fields.some((f:{fieldKey:string;required:boolean})=>f.fieldKey==='identity.middleName'&&f.required));
  const action=async(op:string,data:object={},status=200)=>{
    const {version}=(await db.query('SELECT version FROM admission_requests WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[s.institutionId,s.campusId,id])).rows[0];
    return staff(op,{id,version,...data},status);
  };
  const exempt={reason:'Direct admission'};
  await action('exempt',exempt,409);
  assert.equal((await guest('pay')).url,link.short_url);
  assert.equal(creates,1);
  link.status='paid';link.amount_paid=1;
  await guest('pay',{},409);
  assert(!(await guest('status')).paid);
  link.amount_paid=link.amount;
  await guest('pay',{},409);
  link.payments=[{status:'captured',payment_id:'pay_fixture'}];
  await guest('pay');
  assert((await guest('status')).paid);
  await guest('pay',{},409);
  console.log('Authenticated publication, board policy, fee snapshot, payment retry and capture checks passed.');
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+'/apply.html?'+new URLSearchParams({...s,portal})+'#'+key);
    await page.selectOption('#upload select','guardian');
    const image=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.getContext('2d')!.fillText('Synthetic proof',10,40);
      return canvas.toDataURL().split(',')[1];
    });
    await page.setInputFiles('#upload input',{name:'sample.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
    await page.click('#upload button');
    await page.getByText(/Guardian proof.*Uploaded/).waitFor();
    const proof=(await action('proofs')).files[0];
    assert.equal(proof.kind,'guardian');
    assert.equal(Buffer.from(proof.image,'base64').readUInt16BE(),0xffd8);
    await action('exempt',exempt);
    await action('reserve');
    await action('verify',{birth:'Not required',guardian:'Verified',school:'Not required',mobile:form.mobile,confirmed:true});
    await action('offer',{days:2});
    await guest('accept');
    await action('approve',{roll:'QA1',plan:'Configured',registration:{revision,answers:{}}});
    assert((await guest('status')).invoiced);
    assert.equal((await staff('list',{})).sections.find((r:{id:string})=>r.id===t.id).used,1);
    const invoices=await db.query(`SELECT d.board_id,st.middle_name,d.campus_course_offering_id,d.campus_course_section_id FROM fee_invoices i
      JOIN students st ON st.id=i.student_id AND st.institution_id=i.institution_id AND st.campus_id=i.campus_id
      JOIN student_academic_details d
      ON d.student_id=i.student_id AND d.institution_id=i.institution_id AND d.campus_id=i.campus_id
      WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.plan_id=$3`,[s.institutionId,s.campusId,plan]);
    assert.deepEqual(invoices.rows,[{board_id:boardId,middle_name:'Middle',campus_course_offering_id:t.id,campus_course_section_id:null}]);
    console.log('Browser proof, review, enrollment, board persistence and invoice passed.');
    await db.query(`INSERT INTO campus_course_sections(campus_id,course_id,campus_course_offering_id,section_name,section_code,section_title,sort_order,is_active)
      SELECT campus_id,course_id,id,'Lilly','L','Lilly',1,true FROM campus_course_offerings
      WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[s.institutionId,s.campusId,t.id]);
    await guest('info',{},409);
    assert((await guest('status')).invoiced);
    await page.evaluate(auth=>localStorage.gg_auth=JSON.stringify(auth),login);
    const ready=page.waitForResponse(r=>r.url().includes('/students/list?'));
    await page.goto(origin+'/students.html');
    assert((await ready).ok());
    await page.click('#openStudentCreateBtn');
    await page.locator('#registrationExtra input').first().waitFor({state:'attached'});
    await page.fill('#stuFirstNameInput','Direct');
    await page.fill('#stuDobInput','2018-01-01');
    await page.click('#studentStep6Btn');
    const loaded=page.waitForResponse(r=>r.url().includes('field-policy/effective')&&r.url().includes(boardId));
    await page.selectOption('#stuBoardInput',boardId);
    assert((await loaded).ok());
    await page.locator('#stuMiddleNameInput[required]').waitFor({state:'attached'});
    await page.selectOption('#stuCourseInput',section.courseId);
    await page.selectOption('#stuSectionInput',section.id);
    await page.click('#studentStep8Btn');
    await page.getByLabel('Favourite activity').fill('Reading');
    await page.click('#saveStudentBtn');
    await page.locator('#stuMiddleNameInput').waitFor({state:'visible'});
    await page.fill('#stuMiddleNameInput','Middle');
    await page.click('#studentStep8Btn');
    const saved=page.waitForResponse(r=>r.url().endsWith('/students/upsert'));
    await page.click('#saveStudentBtn');
    const result=await (await saved).json();
    assert(result.ok,result.error);
    assert.equal((await db.query('SELECT FROM student_registration_answers WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3',
      [s.institutionId,s.campusId,result.studentId])).rowCount,1);
    console.log('Authenticated browser Add Student and board-specific validation passed.');
  }finally{await browser.close();}
}finally{
  globalThis.fetch=network;
  stopInboxSignals();
  server.closeAllConnections();
  server.close();
  await db.end();
}
