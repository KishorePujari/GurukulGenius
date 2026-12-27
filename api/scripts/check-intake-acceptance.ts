import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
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
      startDate:'2026-04-01',endDate:'2027-03-31',daily:true,boardId,importActivation:'MANUAL'});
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
  assert.equal(login.activeProfile.roleCode,'SUPER_ADMIN');
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
  const campusApi=origin+'/v1/institution/';
  const listing=await fetch(campusApi+'campuses?institutionId='+s.institutionId,{headers});
  const campusData=await listing.json();
  assert.equal(campusData.canManage,true,campusData.error);
  const setupPath='institution/campus-setup';
  const readSetup={...s,action:'READ'};
  const report=await post(setupPath,readSetup);
  assert.equal(report.campuses[0].stage,'LIVE');
  assert(report.manage);
  await post(setupPath,{...readSetup,institutionId:actor.tenantId},403);
  await post(setupPath,{...s,revision:0,action:'LAUNCH'},409);
  await post(setupPath,{...s,revision:0,action:'DEFER',key:'classes',reason:'Not needed'},409);
  const delegation={...s,action:'ASSIGN',key:'students',owner:login.activeProfile.profileId,due:'2099-01-01',revision:0};
  await post(setupPath,{...delegation,owner:randomUUID()},403);
  await post(setupPath,delegation);
  await post(setupPath,delegation,409);
  for(let i=0;i<2;i++){
    const brief=await post(setupPath,{action:'SUMMARY',institutionId:s.institutionId});
    assert(brief.campuses[0].items.some((t:any)=>t.mine&&!t.assignment&&t.key==='students'));
  }
  assert((await post(setupPath,readSetup)).campuses[0].items.some((t:any)=>t.mine&&t.key==='students'));
  const {processSetup}=await import('../src/services/campus-setup.js');
  await processSetup(2);
  await post(setupPath,{...s,revision:1,action:'RESET',key:'students'});
  assert.equal(campusData.boardOptions.length,2);
  assert.equal((await fetch(campusApi+'institutions',{headers})).status,403);
  assert.equal((await fetch(campusApi+'campuses?institutionId='+actor.tenantId,{headers})).status,403);
  for (const path of ['institution/academic-years','masters/catalog?type=courses','masters/catalog?type=subjects']) {
    const url=origin+'/v1/'+path+(path.includes('?')?'&':'?')+'institutionId=';
    const own=await (await fetch(url+s.institutionId,{headers})).json();
    assert.equal(own.canManage,true,path+': '+own.error);
    assert.equal((await fetch(url+actor.tenantId,{headers})).status,403,path);
  }
  const year={token,institutionId:s.institutionId,yearCode:'2027-28',displayName:'Next',startDate:'2027-04-01',endDate:'2028-03-31'};
  const saveYear='institution/academic-years/upsert',setCurrent='institution/academic-years/set-current';
  const {academicYearId}=await post(saveYear,year);
  const edit={...year,academicYearId,displayName:'Next term'};
  await post(saveYear,edit);
  await post(setCurrent,edit);
  const years=await (await fetch(campusApi+'academic-years?institutionId='+s.institutionId,{headers})).json();
  assert(years.academicYears.some((y:any)=>y.academicYearId===academicYearId&&y.isCurrent&&y.displayName==='Next term'));
  for(const endpoint of [saveYear,setCurrent])await post(endpoint,{...edit,institutionId:actor.tenantId},403);
  await post(setCurrent,{token,institutionId:s.institutionId,academicYearId:campusData.selectedAcademicYearId});
  await post(saveYear,{...edit,isActive:false});
  const campusInput={token,...s,code:'MAIN',name:'Main Campus',boardIds:[boardId,other]};
  await post('institution/campuses/upsert',{...campusInput,institutionId:actor.tenantId},403);
  await post('institution/campuses/upsert',campusInput);
  const structure=new URLSearchParams({...s,academicYearId:campusData.selectedAcademicYearId});
  assert.equal((await fetch(campusApi+'campuses/course-structure?'+structure,{headers})).status,200);
  assert.equal((await fetch(campusApi+'campuses/status',{method:'PATCH',headers,
    body:JSON.stringify({...s,token,isActive:true})})).status,200);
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
  const sectionEdit={...s,token,sectionId:section.id,academicYearId:section.year,courseId:section.courseId,
    sectionName:section.label,details:{code:'A',name:'Sunflower',displayName:section.label,capacity:35}};
  assert.equal((await post('academics/sections/upsert',sectionEdit)).sectionId,section.id);
  assert.equal((await transaction(c=>sections(c,s))).find(r=>r.id===section.id)?.seats,35);
  await post('academics/sections/upsert',{...sectionEdit,details:{code:'A'}});
  const batch={...s,kind:'students',boardId,method:'MANUAL'};
  const history=await post('people-import/history',batch);
  assert.equal(history.settings.method,'MANUAL');
  assert.equal(history.settings.students,false);
  await db.query("UPDATE feature_flags SET is_enabled=true WHERE feature_code='STUDENT_INVITATIONS' AND scope_type='PRODUCT'");
  const workbook=new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from((await post('people-import/template',batch)).file,'base64'));
  const sheet=workbook.worksheets[0];
  const names=sheet.getRow(1).values as string[];
  assert(names.includes('Favourite activity *'));
  assert(names.includes('Student mobile'));
  for(const n of [2,3]){
    const record=sheet.getRow(n);
    record.values=['B'+n,'Child','Test',n===2?t.course:section.course,n===2?'':section.label,'B'+n,'Parent','9100000181','',''];
    names.forEach((label,k)=>{
      if(/date of birth/i.test(label))record.getCell(k).value='2018-04-01';
      if(/middle name/i.test(label))record.getCell(k).value='Middle';
      if(/gender/i.test(label))record.getCell(k).value='OTHER';
      if(label==='Favourite activity *'&&n===2)record.getCell(k).value='Music';
    });
  }
  const encode=async()=>Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64');
  assert.equal((await post('people-import/preview',{...batch,file:await encode()})).invalid,1);
  sheet.getRow(3).getCell(names.indexOf('Favourite activity *')).value='Music';
  sheet.getRow(2).getCell(names.indexOf('Student mobile')).value='9100000182';
  const upload={...batch,file:await encode()};
  const check=await post('people-import/preview',upload);
  assert.equal(check.invalid,0,JSON.stringify(check.preview));
  assert.equal(check.invites,2);
  const commit={...upload,jobId:check.jobId};
  await post('people-import/confirm',{...commit,method:'NONE'},400);
  const savedBatch=await post('people-import/confirm',commit);
  const blockedSection=await post('academics/sections/upsert',{...sectionEdit,isActive:false},400);
  assert.match(blockedSection.error,/enrolled/);
  const sectionList=await (await fetch(origin+'/v1/academics/sections?'+structure,{headers})).json();
  const occupiedSection=sectionList.rows.find((r:any)=>r.sectionId===section.id);
  assert(occupiedSection.isActive && occupiedSection.occupied===1 && occupiedSection.capacity===null);
  const review=await (await fetch(campusApi+'campuses/course-structure?'+structure,{headers})).json();
  for(const courseId of [t.courseId,section.courseId]){
    assert.equal(review.review.find((r:any)=>r.courseId===courseId)?.occupied,1);
    const blocked=await post('institution/campuses/upsert',{...campusInput,academicYearId:section.year,
      enabledCourseIds:review.enabledCourseIds.filter((id:string)=>id!==courseId)},400);
    assert.match(blocked.error,/enrolled/);
  }
  assert.equal(savedBatch.links.length,2);
  await post('academics/sections/upsert',{...sectionEdit,details:{code:'A',capacity:1}});
  sheet.getRow(3).getCell(1).value='EXTRA';
  sheet.getRow(3).getCell(6).value='EXTRA';
  const atLimit=await post('people-import/preview',{...batch,file:await encode()});
  assert.equal(atLimit.totals.Unchanged,1);
  assert.match(atLimit.preview[1].errors.join(' '),/No seats/);
  sheet.getRow(3).getCell(1).value='B3';
  sheet.getRow(3).getCell(6).value='B3';
  await post('academics/sections/upsert',{...sectionEdit,details:{code:'A'}});
  const studentLink=savedBatch.links.find((l:{role:string})=>l.role==='STUDENT');
  const studentCredentials={mobile:'9100000182',password:randomUUID()};
  await post('invitations/activate',{invitation:studentLink.token,...studentCredentials,existing:false});
  assert.equal((await db.query(`SELECT FROM students st JOIN auth_accounts a ON st.import_mobile_lookup=contact_index(a.mobile)
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.admission_number='B2' AND st.student_mobile IS NULL
    AND st.import_mobile_cipher IS NOT NULL AND a.mobile='9100000182'`,[s.institutionId,s.campusId])).rowCount,1);
  assert(!(await post('people-import/confirm',commit)).links);
  const activate={invitation:savedBatch.links.find((l:{role:string})=>l.role==='PARENT').token,mobile:'9100000181',existing:false,password:randomUUID()};
  await post('invitations/activate',activate);
  await post('invitations/activate',activate,409);
  const employee={...s,kind:'staff',method:'MANUAL'};
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from((await post('people-import/template',employee)).file,'base64'));
  book.worksheets[0].getRow(2).values=['EMP1','Parent','Test',activate.mobile,'TEACHING','PERMANENT','TEACHER'];
  const staffFile={...employee,file:Buffer.from(await book.xlsx.writeBuffer()).toString('base64')};
  const staffCheck=await post('people-import/preview',staffFile);
  const teacher=await post('people-import/confirm',{...staffFile,jobId:staffCheck.jobId});
  const reuse={...activate,invitation:teacher.links[0].token,existing:true};
  await post('invitations/activate',{...reuse,password:randomUUID()},409);
  await post('invitations/activate',reuse);
  for(const [data,n] of [[upload,2],[staffFile,1]] as const){
    const repeat=await post('people-import/preview',data);
    assert.equal(repeat.totals.Unchanged,n,JSON.stringify(repeat.preview));
    assert.equal(repeat.invites,0);
    assert.equal(repeat.jobId,null);
  }
  sheet.getRow(2).getCell(2).value='Corrected';
  sheet.getRow(3).getCell(8).value='9100000199';
  const changedFile={...upload,file:await encode()};
  const diff=await post('people-import/preview',changedFile);
  assert.deepEqual(diff.totals,{New:0,Modified:1,Unchanged:0,Conflict:1});
  assert.equal(diff.invites,0);
  await post('people-import/confirm',{...changedFile,jobId:diff.jobId,approved:[3]},400);
  const studentEdit=await post('people-import/confirm',{...changedFile,jobId:diff.jobId,approved:[2]});
  assert.equal(studentEdit.updated,1);
  assert.equal(studentEdit.invited,0);
  assert.equal((await post('people-import/preview',changedFile)).totals.Unchanged,1);
  const employees=book.worksheets[0];
  employees.getCell('F2').value='CONTRACT';
  employees.getRow(3).values=['EMP2','New','Teacher','9100000183','TEACHING','PERMANENT','TEACHER'];
  employees.getRow(4).values=['EMP3','Other','Teacher','bad','TEACHING','PERMANENT','TEACHER'];
  const mixed={...employee,file:Buffer.from(await book.xlsx.writeBuffer()).toString('base64')};
  const initial=await post('people-import/preview',mixed);
  assert.deepEqual(initial.totals,{New:1,Modified:1,Unchanged:0,Conflict:1});
  const onlyNew=await post('people-import/confirm',{...mixed,jobId:initial.jobId});
  assert.equal(onlyNew.updated,0);
  assert.equal(onlyNew.invited,1);
  const next=await post('people-import/preview',mixed);
  assert.deepEqual(next.totals,{New:0,Modified:1,Unchanged:1,Conflict:1});
  const stale=await post('people-import/preview',mixed);
  const applied=await post('people-import/confirm',{...mixed,jobId:next.jobId,approved:[2]});
  assert.equal(applied.updated,1);
  assert.equal(applied.invited,0);
  await post('people-import/confirm',{...mixed,jobId:stale.jobId,approved:[2]},400);
  assert.equal((await post('people-import/preview',mixed)).totals.Unchanged,2);
  console.log('Repeat uploads, selective changes, protected contacts, new-only default and stale previews passed.');
  console.log('Mixed class import, sibling grouping, invitation replay and existing account activation passed.');
  const config={section:t.id,plan,amount:25000,open:true,boardId};
  await staff('capacity',{section:t.id,seats:2});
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
    assert.equal((await staff('list',{})).sections.find((r:{id:string})=>r.id===t.id).used,2);
    const invoices=await db.query(`SELECT d.board_id,st.middle_name,d.campus_course_offering_id,d.campus_course_section_id FROM fee_invoices i
      JOIN students st ON st.id=i.student_id AND st.institution_id=i.institution_id AND st.campus_id=i.campus_id
      JOIN student_academic_details d
      ON d.student_id=i.student_id AND d.institution_id=i.institution_id AND d.campus_id=i.campus_id
      WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.plan_id=$3`,[s.institutionId,s.campusId,plan]);
    assert.deepEqual(invoices.rows,[{board_id:boardId,middle_name:'Middle',campus_course_offering_id:t.id,campus_course_section_id:null}]);
    console.log('Browser proof, review, enrollment, board persistence and invoice passed.');
    const patchStudent=(payload:object,status=200)=>post('students/upsert',{token,payload:{...s,...payload}},status);
    const imported=(await db.query("SELECT id FROM students WHERE institution_id=$1 AND campus_id=$2 AND admission_number='B2'",
      [s.institutionId,s.campusId])).rows[0].id;
    const sameClass={studentId:imported,identity:{firstName:'Child'},academic:{academicYearId:t.year,courseId:t.courseId,rollNumber:'B2'}};
    await patchStudent(sameClass);
    const other=(await db.query("SELECT id FROM students WHERE institution_id=$1 AND campus_id=$2 AND admission_number='B3'",
      [s.institutionId,s.campusId])).rows[0].id;
    assert.match((await patchStudent({...sameClass,studentId:other},400)).error,/No seats/);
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
    const destination=randomUUID(),student=result.studentId,mode='lifecycle';
    const editDirect={studentId:student,identity:{firstName:'Direct',admissionNumber:'DIR01'},
      academic:{academicYearId:section.year,courseId:section.courseId,sectionId:section.id,rollNumber:'A12'}};
    assert.match((await patchStudent({...editDirect,academic:{...editDirect.academic,sectionId:undefined}},400)).error,/section/);
    assert.match((await patchStudent({...editDirect,academic:{...editDirect.academic,rollNumber:'b3'}},400)).error,/roll number/);
    assert.match((await patchStudent({...editDirect,identity:{firstName:'Direct',admissionNumber:'b3'}},400)).error,/admission number/);
    await patchStudent({...editDirect,parents:[{parentType:'FATHER',firstName:'Parent',mobileNumber:activate.mobile},
      {parentType:'MOTHER',firstName:'Second',mobileNumber:'9100055555'}]});
    const contacts={...s,studentId:student,page:1,search:''};
    const familyAccess=await post('invitations/list',contacts);
    assert.deepEqual(familyAccess.rows.map((r:any)=>r.status).sort(),['Activated','Not invited']);
    assert.equal((await post('invitations/list',{...contacts,studentId:randomUUID()})).rows.length,0);
    const secondContact=familyAccess.rows.find((r:any)=>r.status==='Not invited');
    const invite={...s,studentId:student,items:[{id:secondContact.id,version:null}],channel:'MANUAL'};
    await post('invitations/issue',{...invite,studentId:imported},409);
    assert.equal((await post('invitations/issue',invite)).links.length,1);
    assert.equal((await db.query(`SELECT FROM student_parents p JOIN students st ON st.id=p.student_id
      WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=$3 AND p.imported_mobile IS NOT NULL
      AND p.mobile_number LIKE '******%'`,[s.institutionId,s.campusId,student])).rowCount,2);
    await patchStudent({...editDirect,revision:'old'},400);
    await patchStudent(editDirect);
    const details=await db.query(`SELECT d.campus_course_offering_id,d.board_id,st.middle_name FROM student_academic_details d
      JOIN students st ON st.id=d.student_id WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=$3 AND d.is_current`,
      [s.institutionId,s.campusId,student]);
    assert.deepEqual(details.rows,[{campus_course_offering_id:section.offering,board_id:boardId,middle_name:'Middle'}]);
    await page.reload();
    await page.locator('[data-allocate="'+student+'"]:visible').first().click();
    assert.equal(await page.inputValue('#stuSectionInput'),section.id);
    assert.equal(await page.inputValue('#stuRollNoInput'),'A12');
    assert.equal(await page.getAttribute('#stuFatherMobileInput','placeholder'),'******0181');
    assert(await page.isVisible('#saveStudentBtn'));
    await page.click('#closeStudentModalBtn');
    await page.locator('a[href*="studentId='+student+'"]:visible').first().click();
    await page.waitForSelector('#contacts .contact');
    assert.equal(await page.locator('#contacts .contact').count(),2);
    console.log('Direct allocation, duplicate protection, capacity, stale edits, encrypted sibling and parent access passed.');
    {
      const attendanceDate=new Date(Date.now()+19800000).toISOString().slice(0,10);
      const base={...s,token};
      await post('attendance/policies/upsert',{...base,policyCampusId:randomUUID(),policyCode:'OTHER'},403);
      const {policyId}=await post('attendance/policies/upsert',{...base,policyCampusId:s.campusId,policyCode:'DAY',policyName:'Morning and afternoon',
        attendanceMode:'TWICE_DAILY',lateAfter:'09:00',notifyParentOnLate:true,requireReasonForEdit:true});
      await post('attendance/policies/upsert',{...base,policyCode:'DAY',attendanceMode:'DAILY'},409);
      await db.query(`INSERT INTO section_attendance_policy_mappings(institution_id,campus_course_section_id,policy_id,effective_from)
        VALUES($1,$2,$3,$4)`,[s.institutionId,section.id,policyId,attendanceDate]);
      const members=await db.query(`SELECT DISTINCT student_id FROM student_academic_details WHERE institution_id=$1
        AND campus_id=$2 AND campus_course_section_id=$3 AND is_current AND is_active`,[s.institutionId,s.campusId,section.id]);
      const entries=members.rows.map((r:{student_id:string})=>({studentId:r.student_id,status:'PRESENT',
        inTime:r.student_id===student?'09:05':'09:00'}));
      const save='attendance/sessions/upsert';
      assert(entries.some((r:{inTime:string})=>r.inTime==='09:05'));
      const body={...base,attendanceDate,campusCourseSectionId:section.id,periodNo:1,entries,expectedVersion:'0',requestId:randomUUID()};
      await post(save,{...body,entries:[...entries,entries[0]]},400);
      await post(save,{...body,campusId:randomUUID()},403);
      const first=await post(save,body);
      assert.equal(first.counts.lateCount,1);
      assert.equal((await post(save,body)).sessionId,first.sessionId);
      await post(save,{...body,expectedVersion:first.version,requestId:randomUUID()},409);
      const request={...base,studentId:student,fromDate:attendanceDate,toDate:attendanceDate,reason:'Family event'};
      const {leaveRequestId}=await post('attendance/leaves/request',request);
      await post('attendance/leaves/request',request,400);
      await post('attendance/leaves/review',{...base,leaveRequestId,decision:'APPROVE'});
      const morning=await db.query('SELECT leave_count,late_count FROM attendance_sessions WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
        [s.institutionId,s.campusId,first.sessionId]);
      assert.deepEqual(morning.rows[0],{leave_count:1,late_count:0});
      const afternoon=await post(save,{...body,periodNo:2,requestId:randomUUID()});
      assert.equal(afternoon.counts.leaveCount,1);
      console.log('Attendance policy, replay, campus isolation, approved leave and register totals passed.');
    }
    const cipher=async(campus:string)=>(await db.query('SELECT answers_cipher FROM student_registration_answers WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3',
      [s.institutionId,campus,student])).rows[0]?.answers_cipher;
    const original=await cipher(s.campusId);
    await db.query("INSERT INTO campuses(id,institution_id,name,code) VALUES($1,$2,'West','WEST')",[destination,s.institutionId]);
    await db.query('INSERT INTO campus_course_offerings(institution_id,campus_id,academic_year_id,course_id) VALUES($1,$2,$3,$4)',
      [s.institutionId,destination,section.year,section.courseId]);
    const pupil=(await post('enrollment/list',{...s,mode})).items.find((x:{id:string})=>x.id===student);
    assert(pupil);
    const reviewer=token,campusAccount=randomUUID(),profile=randomUUID();
    await db.query("INSERT INTO auth_accounts(id,mobile,password_hash,password_state,force_password_change,is_mobile_verified) VALUES($1,'9100090188',crypt($2,gen_salt('bf')),'USER_SET',false,true)",[campusAccount,password]);
    await db.query("INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default) VALUES($1,$2,$3,$4,'Campus','SYSTEM',true)",
      [profile,campusAccount,s.institutionId,s.campusId]);
    await db.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active) SELECT $1,id,true,true FROM roles WHERE role_code='CAMPUS_ADMIN'",[profile]);
    const maker=(await post('auth/login',{mobile:'9100090188',password})).token;
    token=maker;
    const scopedSetup=await post(setupPath,{action:'READ',institutionId:s.institutionId});
    assert.deepEqual(scopedSetup.campuses.map((r:any)=>r.id),[s.campusId]);
    assert(!scopedSetup.manage&&!scopedSetup.school);
    await post(setupPath,{...readSetup,campusId:destination},403);
    await post(setupPath,delegation,403);
    token=reviewer;
    const transferAction=(operation:string,extra:object={},status=200)=>post('enrollment/transfer',{...s,mode,operation,...extra},status);
    const start={id:student,revision:pupil.revision,destination,reason:'Family relocation'};
    await post('enrollment/move',{...s,mode,...start,kind:'Transferred',section:section.id,roll:'WEST1'},409);
    const own=await transferAction('request',start);
    await transferAction('preview',own,403);
    await transferAction('cancel',own);
    token=maker;
    await transferAction('request',{...start,destination:randomUUID()},403);
    const rejected=await transferAction('request',start);
    await transferAction('request',start,409);
    await transferAction('preview',rejected,403);
    token=reviewer;
    await transferAction('reject',{...rejected,reason:'Please verify the destination'});
    token=maker;
    const pending=await transferAction('request',start);
    token=reviewer;
    const fees=(op:string,extra:object)=>post('fees/'+op,{...s,yearId:section.year,...extra});
    const billPlan=await fees('plan',{name:'Transfer test',due:'2027-02-01',components:[{name:'Books',amount:5000}]});
    const bill=await fees('issue',{plan:billPlan.id,student});
    await fees('collect',{invoice:bill.id,balance:5000,amount:1200,method:'Cash',reference:'TRANSFER-PART'});
    await fees('advance',{student,amount:700,method:'Cash',reference:'TRANSFER-ADV',note:'Credit balance'});
    const preview=await transferAction('preview',pending);
    assert.equal(preview.dues,3800);
    assert.equal(preview.available,700);
    const approve={...pending,section:preview.sections[0].id,roll:'WEST1',dues:3800,available:700};
    await transferAction('approve',{...approve,dues:0},409);
    const occupied=randomUUID();
    await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
      VALUES($1,$2,$3,'WEST-EXISTING','West','West Example')`,[occupied,s.institutionId,destination]);
    await db.query(`INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,campus_course_offering_id,roll_number)
      VALUES($1,$2,$3,$4,$5,$6,'TAKEN')`,[occupied,s.institutionId,destination,section.year,section.courseId,approve.section]);
    await transferAction('approve',{...approve,roll:'TAKEN'},409);
    assert.equal((await fees('credit',{student})).balance,700);
    assert.equal((await db.query('SELECT FROM fee_invoices WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3',
      [s.institutionId,destination,student])).rowCount,0);
    assert.equal((await transferAction('preview',pending)).dues,3800);
    await page.setViewportSize({width:390,height:820});
    await page.goto(origin+'/student_lifecycle.html');
    await page.click('[data-op="transfers"]');
    await page.click('[data-op^="transferReview:"]');
    await page.fill('#regForm input[name="roll"]','WEST1');
    const moved=page.waitForResponse(r=>r.url().endsWith('/enrollment/transfer'));
    await page.click('#regCommit');
    assert.equal((await (await moved).json()).state,'Approved');
    assert.deepEqual(await cipher(destination),original);
    assert.equal(await cipher(s.campusId),undefined);
    await transferAction('approve',approve,409);
    assert.equal((await fees('credit',{student,campusId:destination})).balance,700);
    const balances=(await db.query('SELECT campus_id,balance,paid FROM fee_balances WHERE institution_id=$1 AND student_id=$2',[s.institutionId,student])).rows;
    assert.equal(balances.length,2);
    assert.equal(Number(balances.find(b=>b.campus_id===destination).balance),3800);
    assert.equal(Number(balances.find(b=>b.campus_id===s.campusId).paid),1200);
    assert.equal(Number(balances.find(b=>b.campus_id===s.campusId).balance),0);
    assert.equal((await db.query('SELECT sum(amount)::text AS net FROM student_transfer_credits WHERE institution_id=$1 AND transfer_id=$2',
      [s.institutionId,pending.id])).rows[0].net,'0');
    await post('fees/cancel',{...s,yearId:section.year,invoice:bill.id,balance:0,paid:1200,note:'Old campus'},409);
    assert(!(await fees('list',{campusId:destination})).plans?.some((p:{name:string})=>p.name.startsWith('Transfer ')));
    const received=await post('enrollment/history',{...s,campusId:destination,mode,id:student});
    assert(received.history.some((x:{kind:string})=>x.kind==='Received'));
    assert.equal((await db.query('SELECT FROM student_registration_answers WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3',
      [s.institutionId,destination,student])).rowCount,1);
    token=maker;
    await post('enrollment/history',{...s,mode,id:student},403);
    console.log('Campus transfer, independent review, academic record, partial payment and credit passed.');
    token=reviewer;
    const staged={...s,campusId:destination};
    await db.query("UPDATE campuses SET setup_stage='DRAFT' WHERE institution_id=$1 AND id=$2",[s.institutionId,destination]);
    await post(setupPath,{...staged,action:'START',revision:0});
    await post(setupPath,{...staged,action:'LAUNCH',revision:1},409);
    await db.query("UPDATE institutions SET launch_state='LIVE' WHERE id=$1",[s.institutionId]);
    await post(setupPath,{...staged,action:'LAUNCH',revision:1},409);
    const subject=await db.query("INSERT INTO institution_subjects(institution_id,subject_name) VALUES($1,'Setup subject') RETURNING id",[s.institutionId]);
    const mapping='academics/course-subject-mappings/upsert';
    const scope={institutionId:s.institutionId,courseId:section.courseId};
    const requirement={count:4,paired:true,room:'Lab'};
    await post(mapping,{...scope,token,subjectIds:[subject.rows[0].id],targets:{[subject.rows[0].id]:requirement}});
    await post(mapping,{...scope,token},400);
    await post(mapping,{...scope,token,subjectIds:[randomUUID()]},400);
    token=maker;
    await post(mapping,{...scope,token,subjectIds:[]},403);
    token=reviewer;
    const mapped=await (await fetch(origin+'/v1/academics/course-subject-mappings?'+new URLSearchParams(scope),{headers})).json();
    assert.deepEqual(mapped.mappedSubjectIds,[subject.rows[0].id]);
    assert.deepEqual(mapped.subjectRows.find((x:any)=>x.subjectId===subject.rows[0].id).target,requirement);
    const teacher=(await db.query(`INSERT INTO staff(institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
      VALUES($1,$2,'Visiting','Visiting Teacher',gen_random_uuid()::text) RETURNING id`,[s.institutionId,s.campusId])).rows[0].id;
    await db.query("INSERT INTO staff_employment(staff_id,staff_category,employment_status,employment_type) VALUES($1,'TEACHING','ACTIVE','VISITING')",[teacher]);
    const hours='timetable/teacherHours',employee={...s,manage:true,teacher};
    const policy={windows:[{days:[1,3],start:'09:00',end:'12:00'}],daily:3,travel:30};
    assert.equal((await post(hours,employee)).teacher.visiting,true);
    await post(hours,{...employee,campusId:destination},403);
    await post(hours,{...employee,change:{version:0,policy:{windows:[]}}},409);
    const update={...employee,change:{version:0,policy}};
    assert.equal((await post(hours,update)).teacher.version,1);
    await post(hours,update,409);
    assert.deepEqual((await post(hours,employee)).teacher.policy,policy);
    const composer='academics/section-assignments/composer';
    const staffing={institutionId:s.institutionId,sectionId:section.id};
    const readStaff=async()=> (await fetch(origin+'/v1/'+composer+'?'+new URLSearchParams(staffing),{headers})).json();
    const roster=await readStaff();
    const role=roster.roles.find((r:any)=>r.roleCode==='SUBJECT_TEACHER');
    assert(roster.teacherCandidates.some((t:any)=>t.staffId===teacher&&!t.mobileNumber));
    const assignment={softwareRoleId:role.softwareRoleId,institutionSubjectId:subject.rows[0].id,
      staffId:teacher,expectedId:null,validFrom:'2026-01-01',remarks:'Test'};
    const changes={...staffing,token,partial:true,assignments:[assignment]};
    await post(composer+'/upsert',changes);
    await post(composer+'/upsert',changes,400);
    const firstAssignment=(await readStaff()).assignments.find((r:any)=>r.staffId===teacher);
    assert.equal(firstAssignment.validFrom,assignment.validFrom);
    await post('academics/section-assignments/upsert',{...staffing,token,classTeacherStaffId:teacher});
    assert((await readStaff()).assignments.some((r:any)=>r.assignmentId===firstAssignment.assignmentId));
    await post(composer+'/upsert',{...changes,assignments:[{...assignment,staffId:undefined,expectedId:firstAssignment.assignmentId}]});
    assert(!(await readStaff()).assignments.some((r:any)=>r.assignmentId===firstAssignment.assignmentId));
    await post('academics/section-assignments/upsert',{...staffing,token});
    token=maker;
    assert.equal((await post(hours,employee)).teacher.version,1);
    await post(hours,{...employee,campusId:destination},403);
    await post(hours,{...update,campusId:destination},403);
    await post(hours,{...employee,institutionId:actor.tenantId},403);
    token=reviewer;
    const retained={id:randomUUID(),teacher,days:[1],start:'09:00',end:'11:00',from:'2026-04-01',to:'2027-03-31'};
    const originalDraft={days:[1],slots:[],events:[],cover:[],unavailable:[],teachingHours:[retained]};
    await db.query(`INSERT INTO academic_schedules(institution_id,campus_id,academic_year_id,version,draft,updated_by,published_version,published)
      VALUES($1,$2,$3,1,$4,$5,1,$4)`,[s.institutionId,s.campusId,section.year,originalDraft,login.activeProfile.profileId]);
    const timetableScope={...s,manage:true,yearId:section.year};
    assert.deepEqual((await post(hours,employee)).restrictions[0].windows,[retained]);
    await post('timetable/save',{...timetableScope,version:1,plan:{...originalDraft,teachingHours:[]}},409);
    await post('timetable/save',{...timetableScope,version:1,plan:{...originalDraft,teachingHours:undefined}});
    const revised={days:[3],start:'09:00',end:'10:00',from:retained.from,to:retained.to};
    const changeYear=(version:number)=>({...employee,change:{version:1,policy,
      restrictions:[{yearId:section.year,version,windows:[revised]}]}});
    await post(hours,changeYear(1),409);
    assert.equal((await post(hours,employee)).teacher.version,1);
    const changedHours=await post(hours,changeYear(2));
    assert.deepEqual(changedHours.restrictions[0].windows[0].days,[3]);
    const readBack=await post('timetable/read',{...timetableScope,start:retained.from});
    assert.deepEqual(readBack.teacherLimits[teacher].windows,policy.windows);
    assert.equal(readBack.version,3);
    assert.equal(readBack.publishedVersion,1);
    assert.deepEqual(readBack.plan.teachingHours,changedHours.restrictions[0].windows);
    await post('timetable/publish',{...timetableScope,version:3,plan:readBack.plan});
    console.log('Subject defaults, visiting teacher hours, stale writes and campus isolation passed.');
    assert.equal((await post(setupPath,{...staged,action:'READ'})).campuses[0].canLaunch,true);
    await post(setupPath,{...staged,action:'LAUNCH',revision:1});
    assert.equal((await post(setupPath,{...staged,action:'READ'})).campuses[0].stage,'LIVE');
    assert.equal((await post(setupPath,readSetup)).campuses[0].revision,2);
    console.log('Scoped campus setup, assignment, stale changes, role isolation and launch passed.');
    token=maker;
    const parentCredentials={mobile:activate.mobile,password:activate.password};
    const childBefore=await post('auth/login',studentCredentials);
    token=childBefore.token;
    await post(hours,employee,403);
    token=maker;
    const parentBefore=await post('auth/login',parentCredentials);
    const wards=async()=> (await post('enrollment/wards',{institutionId:s.institutionId})).wards
      .map((w:{admissionNumber:string})=>w.admissionNumber).sort();
    token=childBefore.token;
    assert.deepEqual(await wards(),['B2']);
    await db.query('INSERT INTO campus_course_offerings(institution_id,campus_id,academic_year_id,course_id) VALUES($1,$2,$3,$4)',
      [s.institutionId,destination,t.year,t.courseId]);
    const familyMove=async(admission:string,roll:string)=>{
      token=maker;
      const child=(await post('enrollment/list',{...s,mode})).items.find((x:{admission:string})=>x.admission===admission);
      assert(child);
      const request=await transferAction('request',{id:child.id,revision:child.revision,destination,reason:'Family relocation'});
      token=reviewer;
      const view=await transferAction('preview',request);
      await transferAction('approve',{id:request.id,section:view.sections[0].id,roll,dues:view.dues,available:view.available});
    };
    await familyMove('B2','WEST2');
    token=childBefore.token;
    const staleSession=await fetch(origin+'/v1/enrollment/wards',{method:'POST',headers:{Authorization:'Bearer '+token,
      'Content-Type':'application/json'},body:JSON.stringify({institutionId:s.institutionId})});
    assert([401,403].includes(staleSession.status));
    const childAfter=await post('auth/login',studentCredentials);
    assert.equal(childAfter.activeProfile.campusId,destination);
    token=childAfter.token;
    assert.deepEqual(await wards(),['B2']);
    const family=await post('auth/login',parentCredentials);
    token=family.token;
    const choose=async(campus:string)=>{
      const options=family.profiles.filter((p:{campusId:string;roleCode:string})=>p.campusId===campus&&p.roleCode==='PARENT');
      assert.equal(options.length,1);
      await post('auth/profile/select',{token,profileId:options[0].profileId});
    };
    await choose(s.campusId);
    assert.deepEqual(await wards(),['B3']);
    await choose(destination);
    assert.deepEqual(await wards(),['B2','DIR01']);
    await familyMove('B3','WEST3');
    const merged=await post('auth/login',parentCredentials);
    assert.equal(merged.profiles.length,parentBefore.profiles.length-1);
    assert(!merged.profiles.some((p:any)=>p.roleCode==='PARENT'&&p.campusId===s.campusId));
    assert(merged.profiles.some((p:{campusId:string;roleCode:string})=>p.roleCode==='TEACHER'&&p.campusId===s.campusId));
    token=merged.token;
    await choose(destination);
    assert.deepEqual(await wards(),['B2','B3','DIR01']);
    console.log('Original family credentials, stale session, split siblings, destination reuse and separate teacher profile passed.');
    const sendBack=async(roll:string)=>{
      token=reviewer;
      const child=(await post('enrollment/list',{...s,campusId:destination,mode})).items.find((x:{admission:string})=>x.admission==='B3');
      const request=await transferAction('request',{campusId:destination,id:child.id,revision:child.revision,
        destination:s.campusId,reason:'Return to original campus'});
      token=secondReviewer;
      const view=await transferAction('preview',{campusId:destination,id:request.id});
      await transferAction('approve',{campusId:destination,id:request.id,section:view.sections[0].id,roll,
        dues:view.dues,available:view.available});
    };
    const second=randomUUID(),secondProfile=randomUUID();
    await db.query("INSERT INTO auth_accounts(id,mobile,password_hash,password_state,force_password_change,is_mobile_verified) VALUES($1,'9100090189',crypt($2,gen_salt('bf')),'USER_SET',false,true)",[second,password]);
    await db.query("INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default) VALUES($1,$2,$3,$4,'Reviewer','SYSTEM',true)",
      [secondProfile,second,s.institutionId,destination]);
    await db.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active) SELECT $1,id,true,true FROM roles WHERE role_code='SUPER_ADMIN'",[secondProfile]);
    const secondReviewer=(await post('auth/login',{mobile:'9100090189',password})).token;
    await sendBack('BACK3');
    token=(await post('auth/login',parentCredentials)).token;
    await choose(s.campusId);
    assert.deepEqual(await wards(),['B3']);
    await familyMove('B3','WEST3');
    const retired=await db.query('UPDATE auth_profiles SET is_active=false WHERE institution_id=$1 AND campus_id=$2 AND retired_by_transfer IS NOT NULL RETURNING id',
      [s.institutionId,s.campusId]);
    assert.equal(retired.rowCount,1);
    await sendBack('BACK3');
    const finalLogin=await post('auth/login',parentCredentials);
    assert(!finalLogin.profiles.some((p:{campusId:string;roleCode:string})=>p.roleCode==='PARENT'&&p.campusId===s.campusId));
    token=finalLogin.token;
    await choose(destination);
    assert.deepEqual(await wards(),['B2','DIR01']);
    console.log('Return transfer and explicit administrative deactivation passed.');
    const campusWrite='institution/campuses/upsert';
    const newCampus={institutionId:s.institutionId,name:'east McDonald campus',district:'Bengaluru Urban'};
    await post(campusWrite,{...newCampus,token},403);
    token=reviewer;
    const added=await post(campusWrite,{...newCampus,token});
    const loadSite=async()=> (await (await fetch(campusApi+'campuses?institutionId='+s.institutionId,{headers})).json())
      .campuses.find((c:any)=>c.campusId===added.campusId);
    const east=await loadSite();
    assert.match(east.code,/^C-[A-F0-9]{8}$/);
    assert.equal(east.name,'East McDonald Campus');
    assert.equal(east.district,newCampus.district);
    await post(campusWrite,{token,institutionId:s.institutionId,campusId:east.campusId,code:east.code,name:'east'});
    assert.equal((await loadSite()).district,newCampus.district);
    console.log('Campus code generation, district preservation and name normalization passed.');
    const designer='students/field-policy/designer';
    const proposal={institutionId:s.institutionId,registrationType:'employee',overrideCampusId:s.campusId,
      action:'draft',revision:0,fields:[{fieldKey:'employee.email',mode:'required'}]};
    token=maker;
    await post(designer,{...proposal,overrideCampusId:destination},403);
    await post(designer,{...proposal,overrideCampusId:undefined},403);
    await post(designer,{...proposal,action:'publish'},403);
    await post(designer,proposal);
    token=reviewer;
    await post(designer,{...proposal,revision:1,action:'publish'});
    const employeeForm=await (await fetch(origin+'/v1/hr-staff/validation-rules?registration=1&'+new URLSearchParams(s),{headers})).json();
    assert(employeeForm.registration?.rules.some((f:any)=>f.fieldKey==='employee.email'&&f.required),employeeForm.error);
    const hire={token,...s,mobileNumber:'9100090155',firstName:'New',staffType:'TEACHING',
      registration:{revision:employeeForm.registration.publishedRevision,answers:{}}};
    await post('hr-staff/staff/upsert',hire,400);
    const hired=await post('hr-staff/staff/upsert',{...hire,email:'teacher@example.org',panNumber:'ABCDE1234F'});
    assert(hired.id);
    await post('hr-staff/staff/upsert',{...hire,staffId:hired.id},400);
    await post('hr-staff/staff/upsert',{...hire,staffId:hired.id,email:'teacher@example.org',panNumber:'XXXXXX234F'});
    assert.equal((await db.query('SELECT pgp_sym_decrypt(pan_encrypted,$2) AS pan FROM staff_government_ids WHERE staff_id=$1',
      [hired.id,process.env.STUDENT_PII_SECRET])).rows[0].pan,'ABCDE1234F');
    await post('hr-staff/validation-rules/upsert',{token,institutionId:s.institutionId,requireEmail:false},403);
    console.log('Employee campus proposals, publisher separation and required fields passed.');
  }finally{await browser.close();}
}finally{
  globalThis.fetch=network;
  stopInboxSignals();
  server.closeAllConnections();
  server.close();
  await db.end();
}
