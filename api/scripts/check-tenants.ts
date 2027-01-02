import {once} from 'node:events';
import ExcelJS from 'exceljs';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {app} from '../src/server.js';
import {boundaries,endpoints} from './endpoint-boundaries.js';
import {checkSeparateContracts} from './check-separate-contracts.js';
import {assignmentsForDuty,dutyCount,publishedEvents,teacherHomework} from '../src/repositories/offline-data.js';
import {resolveTenantAccessFromToken,resolveProfileAccess} from '../src/services/tenant-access-service.js';
import {sharedBinding} from '../src/services/feature-policy.js';
import {resetFixtureBuckets} from '../src/middleware/rate-limit.js';
import {stopInboxSignals} from '../src/services/inbox-events.js';

const fixture=process.env.RELEASE_FIXTURE;
assert.ok(fixture && /^\/tmp\/gg-ci-\w+$/.test(fixture) && process.env.NODE_ENV==='test');
assert.equal((await db.query('SHOW data_directory')).rows[0].data_directory.replace(/^\/private/,'').replace(/\/$/,''),fixture+'/data');
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const address=server.address();
assert.ok(address && typeof address!=='string');
const base='http://127.0.0.1:'+address.port+'/v1/';
async function request(path:string,token='',body?:object,status=200,method=body?'POST':'GET'){
  const url=path.startsWith('/')?new URL(path,base):new URL(base+path);
  assert.equal(url.origin,new URL(base).origin);
  const bearerOnly=/^\/v1\/(?:dashboard(?:\/|$)|routing\/|monitoring\/|people-import\/|onboarding\/|sync-telemetry\/(device|download|school)$|attendance\/offline-roster$|enrollment\/wards$)/.test(url.pathname);
  const res=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body?JSON.stringify(token&&!bearerOnly&&!/^\/v1\/(timetable|licenses)\//.test(url.pathname)&&url.pathname!=='/v1/executive/simulate'?{...body,token}:body):undefined});
  if(url.pathname==='/v1/giving/certificate'&&status===200){
    assert.equal(res.status,200);
    assert.match(res.headers.get('content-type')||'',/^application\/pdf/);
    assert.match(res.headers.get('cache-control')||'',/no-store/);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
    return;
  }
  const json=await res.json().catch(()=>({}));
  assert.equal(res.status,status,path.split('?')[0]+' returned '+res.status+' '+(json.error||''));
  if(status===200)assert.equal(json.ok,true);
  return json;
}
async function school(code:string){
  const id=randomUUID(),campus=randomUUID();
  await db.query('INSERT INTO institutions(id,code,name) VALUES($1,$2,$2)',[id,code]);
  await db.query('INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,$3,$3)',[campus,id,code]);
  return {institutionId:id,campusId:campus};
}
async function fixtureProfile(s:Awaited<ReturnType<typeof school>>,role:string,mobile:string){
  const password=randomUUID(),account=randomUUID(),profile=randomUUID();
  await db.query(`INSERT INTO auth_accounts(id,mobile,password_hash,password_state,force_password_change,is_mobile_verified)
    VALUES($1,$2,crypt($3,gen_salt('bf')),'USER_SET',false,true)`,[account,mobile,password]);
  await db.query(`INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default)
    VALUES($1,$2,$3,$4,$5,$6,true)`,[profile,account,s.institutionId,s.campusId,role,role==='PARENT'?'PARENT':'SYSTEM']);
  assert.equal((await db.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code=$2`,[profile,role])).rowCount,1);
  return {accountId:account,activeProfile:{profileId:profile,roleCode:role,tenantId:s.institutionId,campusId:s.campusId},password};
}
async function login(s:Awaited<ReturnType<typeof school>>,role:string,mobile:string){
  const {password}=await fixtureProfile(s,role,mobile);
  const {token}=await request('auth/login','',{mobile,password});
  assert.ok(token);
  const context=await request('auth/me/bootstrap',token);
  assert.equal(context.activeProfile.tenantId,s.institutionId);
  return token;
}
async function roleMatrix(pilotId:string){
  const s=await school('POLICY_MATRIX'),foreign=await school('POLICY_OTHER');
  const nativeFetch=globalThis.fetch;
  const links=new Map<string,Record<string,unknown>>();
  process.env.FEE_RAZORPAY_SCHOOLS=JSON.stringify({[s.institutionId]:{key:'rzp_test_matrix',secret:randomUUID(),webhook:randomUUID()}});
  globalThis.fetch=async(input,init)=>{
    const url=new URL(input instanceof Request?input.url:String(input));
    if(url.origin===new URL(base).origin)return nativeFetch(input,init);
    assert.equal(url.origin,'https://api.razorpay.com');
    const root='/v1/payment_links';
    if(init?.method==='POST'){
      assert.equal(url.pathname,root);
      const {amount,currency,reference_id}=JSON.parse(String(init.body));
      const id='plink_'+randomUUID().replaceAll('-','');
      const link={id,amount,currency,reference_id,amount_paid:0,status:'created',short_url:'https://rzp.io/'+id};
      links.set(root+'/'+id,link);
      return Response.json(link);
    }
    if(url.pathname===root)return Response.json({payment_links:[...links.values()].filter(l=>l.reference_id===url.searchParams.get('reference_id'))});
    assert(links.has(url.pathname));
    return Response.json(links.get(url.pathname));
  };
  const sibling=randomUUID();
  const yearId=randomUUID();
  await db.query(`INSERT INTO institution_academic_years(id,institution_id,year_code,display_name,start_date,end_date,is_current)
    VALUES($1,$2,'2026','Matrix year','2026-04-01','2027-03-31',true)`,[yearId,s.institutionId]);
  await db.query("INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,'SECOND','Second')",[sibling,s.institutionId]);
  const boardOwner=await login(s,'SUPER_ADMIN','9100010101');
  await request('hr-staff/leave/policies/upsert',boardOwner,{leaveType:'MATRIX',annualQuotaDays:10,requiresManagerApproval:true});
  const boardDraft={...s,title:'Matrix notice',contentText:'Synthetic announcement',requiresAcknowledgement:true};
  const makeNotice=async(campusId:string)=>(await request('notices/upsert',boardOwner,{...boardDraft,campusId})).noticeId;
  const siblingNotice=await makeNotice(sibling);
  const circular=async(extra:object)=>(await request('circulars/upsert',boardOwner,{...boardDraft,status:'PUBLISHED',...extra})).circularId;
  const announcement=await circular({});
  const unpublished=await circular({status:'DRAFT'});
  const hidden=await circular({targetRoles:['COMPANY_CEO']});
  const adjacent=await circular({campusId:sibling});
  const poll={circularType:'POLL',responseMode:'SINGLE_SELECT',requiresResponse:true,
    responseOptions:[{optionLabel:'First'},{optionLabel:'Second'}]};
  const pollId=await circular(poll),otherPollId=await circular(poll);
  const option=async(id:string)=>(await db.query(`SELECT o.id FROM circular_response_options o
    JOIN circulars c ON c.id=o.circular_id WHERE c.institution_id=$1 AND c.id=$2 LIMIT 1`,[s.institutionId,id])).rows[0].id;
  const validOption=await option(pollId),unrelatedOption=await option(otherPollId);
  const foreignOwner=await login(foreign,'SUPER_ADMIN','9100010102');
  const foreignNotice=(await request('notices/upsert',foreignOwner,{...boardDraft,...foreign})).noticeId;
  const sample=randomUUID(),otherSchool=randomUUID(),otherCampus=randomUUID();
  const guardian=await fixtureProfile(s,'PARENT','9100010111');
  const secondGuardian=await fixtureProfile(s,'PARENT','9100010112');
  const responder=await fixtureProfile(s,'PRINCIPAL','9100010113');
  const technician=(await fixtureProfile(s,'CAMPUS_ADMIN','9100010117')).activeProfile.profileId;
  const busDriver=(await fixtureProfile(s,'DRIVER','9100010118')).activeProfile.profileId;
  await db.query("UPDATE auth_profiles SET profile_type='STAFF' WHERE id=$1",[technician]);
  const gate=randomUUID();
  await db.query("INSERT INTO visitor_gates(id,institution_id,campus_id,name,pickup_from,created_by) VALUES($1,$2,$3,'Main','00:00',$4)",
    [gate,s.institutionId,s.campusId,technician]);
  const adjacentUser=await fixtureProfile({...s,campusId:sibling},'PARENT','9100010114');
  const external=await fixtureProfile(foreign,'PARENT','9100010115');
  const template=async(school:string,campus:string)=>{
    const id=randomUUID();
    await db.query(`INSERT INTO notification_templates(id,institution_id,campus_id,template_code,template_name,channel_type,body_template)
      VALUES($1,$2,$3,$4,'Matrix','IN_APP','Fixture only')`,[id,school,campus,id]);
    return id;
  };
  const localTemplate=await template(s.institutionId,s.campusId),externalTemplate=await template(foreign.institutionId,foreign.campusId);
  const adjacentTemplate=await template(s.institutionId,sibling);
  const siblingRule=await request('notifications/reminder-rules',boardOwner,{
    campusId:sibling,ruleCode:'SIBLING_TEST',ruleName:'Other campus',ruleType:'CUSTOM',
    targetRoles:['PRINCIPAL'],isEnabled:false
  },200,'PUT');
  const employee=randomUUID(),outsideEmployee=randomUUID(),foreignEmployee=randomUUID(),unassigned=randomUUID();
  for(const [id,schoolId,campus] of [[employee,s.institutionId,s.campusId],[outsideEmployee,s.institutionId,sibling],
    [foreignEmployee,foreign.institutionId,foreign.campusId],[unassigned,s.institutionId,null]]){
    await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
      VALUES($1,$2,$3,'Fixture','Fixture Staff',$4)`,[id,schoolId,campus,id!.slice(0,10)]);
  }
  for(const [id,schoolId,campus] of [[sample,s.institutionId,s.campusId],[otherCampus,s.institutionId,sibling],
    [otherSchool,foreign.institutionId,foreign.campusId]]){
    await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
      VALUES($1,$2,$3,$4,'Student','Matrix Test')`,[id,schoolId,campus,id.slice(0,10)]);
  }
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9100010111')",[sample]);
  const courseId=randomUUID();
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'FATHER','9100010112')",[sample]);
  const parentLogin=async(mobile:string,password:string)=>(await request('auth/login','',{mobile,password})).token;
  const first=await parentLogin('9100010111',guardian.password),secondParent=await parentLogin('9100010112',secondGuardian.password);
  const parentsOnly={targetRoles:['PARENT']};
  if(process.env.NOTICE_FIXTURE==='1'){
    resetFixtureBuckets();
    const {processCirculars}=await import('../src/services/circular-jobs.js');
    const reader=await login(s,'CAMPUS_ADMIN','9199900022');
    const teacher=await login(s,'TEACHER','9199900023');
    const wide=(await request('notices/upsert',boardOwner,{institutionId:s.institutionId,title:'School wide',...parentsOnly})).noticeId;
    await request('notices/'+wide,reader,undefined,404);
    await request('notices/'+wide,teacher,undefined,404);
    await request('notices',teacher);
    await request('notices',reader);
    const siblingId=randomUUID();
    await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
      VALUES($1,$2,$3,$4,'Sibling','Sibling Test')`,[siblingId,s.institutionId,s.campusId,siblingId.slice(0,10)]);
    await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9100010111')",[siblingId]);
    const {noticeId}=await request('notices/upsert',boardOwner,{...boardDraft,...parentsOnly,status:'PUBLISHED'});
    const {revision}=(await request('notices?board=1&studentId='+sample,first)).rows[0];
    await request('notices/receipt',first,{...s,noticeId,revision,studentId:sample,action:'acknowledge'});
    assert((await request('notices?board=1&studentId='+sample,secondParent)).rows[0].acknowledgedAt);
    assert.equal((await request('notices?board=1&studentId='+siblingId,first)).rows[0].readAt,null);
    await processCirculars(20);
    await request('notices/publish',boardOwner,{...s,noticeId});
    await processCirculars(20);
    const queued=await db.query(`SELECT profile_id FROM notification_delivery_queue WHERE institution_id=$1
      AND channel='IN_APP' AND payload_json->>'notificationCode'='NOTICE_PUBLISHED'`,[s.institutionId]);
    for(const parent of [guardian,secondGuardian])
      assert.equal(queued.rows.filter(r=>r.profile_id===parent.activeProfile.profileId).length,1);
    console.log('Notice draft isolation, sibling separation and one queued notification per parent passed');
    globalThis.fetch=nativeFetch;
    return;
  }
  const anonymous=await circular({...parentsOnly,...poll,privatePoll:true});
  await request('circulars/response',first,{...s,studentId:sample,circularId:anonymous,responseMode:'SINGLE_SELECT',selectedOptionId:await option(anonymous)});
  const results=await request('circulars/'+anonymous+'/responses',boardOwner);
  assert.deepEqual(results.rows,[]);
  assert.equal(results.tracking.results.reduce((n:number,r:{votes:number})=>n+r.votes,0),1);
  await request('circulars/publish',boardOwner,{...s,circularId:anonymous,withdraw:true,revision:1});
  await request('circulars/'+anonymous,first,undefined,404);
  const ack=await circular(parentsOnly);
  await request('circulars/acknowledge',first,{...s,circularId:ack});
  const familyReport=await request('circulars/'+ack+'/responses',boardOwner);
  assert.equal(familyReport.tracking.rows.length,1);
  assert.equal(familyReport.tracking.rows[0].done,true);
  assert.equal(familyReport.tracking.rows[0].guardian_log.length,2);
  assert.equal((await request('circulars/'+ack+'?studentId='+sample,secondParent)).row.ackedByMe,true);
  assert.equal((await request('circulars/remind',boardOwner,{...s,circularId:ack})).remindedCount,0);
  const consent=await circular({...parentsOnly,circularType:'CONSENT',responseMode:'CONSENT',requiresResponse:true});
  const answer={...s,circularId:consent,responseMode:'CONSENT',consentValue:true,studentId:sample};
  await request('circulars/response',first,answer);
  await request('circulars/response',secondParent,{...answer,consentValue:false},400);
  assert.equal((await request('circulars/'+consent,secondParent)).row.myResponse.consent_value,true);
  assert.equal((await request('circulars/'+consent+'/responses',boardOwner)).rows[0].student_name,'Matrix Test');
  const siblingChild=randomUUID();
  await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
    VALUES($1,$2,$3,$4,'Sibling','Sibling Test')`,[siblingChild,s.institutionId,s.campusId,siblingChild.slice(0,10)]);
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9100010111')",[siblingChild]);
  await request('circulars/acknowledge',first,{...s,circularId:ack,studentId:sample});
  const byChild=await request('circulars/'+ack+'/responses',boardOwner);
  assert.equal(byChild.tracking.rows.filter((r:{done:boolean})=>r.done).length,1);
  assert.equal(byChild.tracking.rows.find((r:{label:string})=>r.label==='Sibling Test').read_at,null);
  const unread=await request('circulars?bucket=pending&studentId='+siblingChild,first);
  assert.equal(unread.rows.find((r:{circularId:string})=>r.circularId===ack).ackedByMe,false);
  await db.query('DELETE FROM student_parents WHERE student_id=$1',[siblingChild]);
  await db.query('DELETE FROM students WHERE institution_id=$1 AND id=$2',[s.institutionId,siblingChild]);
  await db.query("DELETE FROM student_parents WHERE student_id=$1 AND mobile_number='9100010112'",[sample]);
  await db.query('DELETE FROM circulars WHERE institution_id=$1 AND id=ANY($2)',[s.institutionId,[ack,consent]]);
  console.log('Shared family receipts and conflicting consent passed');
  const matrixSubject=randomUUID();
  await db.query("INSERT INTO institution_subjects(id,institution_id,subject_name) VALUES($1,$2,'Matrix subject')",[matrixSubject,s.institutionId]);
  await db.query("INSERT INTO institution_courses(id,institution_id,course_code,course_name) VALUES($1,$2,'MATRIX','Matrix class')",[courseId,s.institutionId]);
  const makeRegister=async(campus:string,student:string)=>{
    const sectionId=randomUUID(),sessionId=randomUUID();
    await db.query(`WITH offering AS (
      INSERT INTO campus_course_offerings(institution_id,campus_id,course_id,academic_year_id)
      VALUES($1,$2,$3,$4) RETURNING id)
      INSERT INTO campus_course_sections(id,campus_id,course_id,section_name,campus_course_offering_id)
      SELECT $5,$2,$3,'Matrix',id FROM offering`,[s.institutionId,campus,courseId,yearId,sectionId]);
    await db.query(`INSERT INTO attendance_sessions(id,institution_id,campus_id,academic_year_id,campus_course_section_id,attendance_date)
      VALUES($1,$2,$3,$4,$5,'2026-06-03')`,[sessionId,s.institutionId,campus,yearId,sectionId]);
    await db.query("INSERT INTO attendance_entries(institution_id,session_id,student_id,status) VALUES($1,$2,$3,'PRESENT')",
      [s.institutionId,sessionId,student]);
    return {sectionId,sessionId};
  };
  const localClass=await makeRegister(s.campusId,sample),otherClass=await makeRegister(sibling,otherCampus);
  const foreignPolicy=randomUUID();
  const siblingPolicy=randomUUID();
  await db.query("INSERT INTO attendance_policies(id,institution_id,campus_id,policy_name,policy_code) VALUES($1,$2,$3,'Sibling policy','SIBLING')",
    [siblingPolicy,s.institutionId,sibling]);
  const assignmentRole=(await db.query('SELECT id FROM software_class_assignment_roles WHERE is_active ORDER BY id LIMIT 1')).rows[0].id;
  await db.query("INSERT INTO attendance_policies(id,institution_id,policy_name,policy_code) VALUES($1,$2,'Other policy','OTHER')",
    [foreignPolicy,foreign.institutionId]);
  await db.query(`INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,campus_course_section_id)
    VALUES($1,$2,$3,$4,$5,$6)`,[sample,s.institutionId,s.campusId,yearId,courseId,localClass.sectionId]);
  const privateWork=randomUUID(),neighborWork=randomUUID();
  const boardId=(await db.query("INSERT INTO product_boards(board_code,board_name) VALUES('MATRIX_TEST','Matrix test') RETURNING id")).rows[0].id;
  await db.query(`INSERT INTO homework(id,institution_id,campus_id,course_id,section_id,title,due_at,status,assigned_by_profile_id)
    VALUES ($1,$2,$3,$4,$5,'Private','2026-06-05','DRAFT',$6),($7,$2,$8,$4,$9,'Sibling','2026-06-05','PUBLISHED',$6)`,
    [privateWork,s.institutionId,s.campusId,courseId,localClass.sectionId,responder.activeProfile.profileId,neighborWork,sibling,otherClass.sectionId]);
  const adminPaths=endpoints(app).filter(k=>/^POST \/v1\/(governance|accreditation|store(?:\/assets)?|facilities|fees\/(accounts|finance|books)|executive)\/\w+$/.test(k)
    &&!k.endsWith('/accounts/register')&&!k.endsWith('/finance/sync'));
  const roots:Record<string,string[]>={
    academics:['academics.view','academics.manage'],attendance:['attendance.view','attendance.manage'],
    fees:['fees.view','fees.manage'],students:['students.view','students.manage'],
    transport:['transport.view','transport.manage'],'hr-staff':['hr.view','hr.manage'],
    masters:['masters.view','masters.manage','access_control.manage'],
    bot:['support.bot.use','support.manage','access_control.manage']
  };
  let verified=0,scopeChecks=0;
  const roles=(await db.query('SELECT role_code FROM roles WHERE is_active ORDER BY role_code')).rows;
  const protectedPaths=await boundaries(app,roles.map(r=>r.role_code),s.institutionId,foreign.institutionId);
  resetFixtureBuckets();
  await checkSeparateContracts(base,endpoints(app).filter(key=>!protectedPaths.includes(key)),s,foreign,sibling,localClass.sectionId,
    await fixtureProfile(s,'TEACHER','9167771111'),await fixtureProfile(foreign,'TEACHER','9167771112'),boardOwner);
  resetFixtureBuckets();
  const familyPaths=protectedPaths.filter(k=>/^POST \/v1\/(lms|planning|support|school-health|hostel|visitor|alumni|surveys|giving|library|transport|timetable|exams)\/\w+$/.test(k)
    && !/^POST \/v1\/(giving\/(check|checkout)|transport\/live|timetable\/(generate|recommend|teacherHours))$/.test(k));
  const bindings=(await db.query(`SELECT upper(c.feature_code) AS feature_code,c.allow_institution_override,lower(p.permission_code) AS permission_code FROM product_capabilities c
    LEFT JOIN capability_permission_map m ON m.capability_id=c.id AND m.is_active
    LEFT JOIN rbac_permissions p ON p.id=m.permission_id AND p.is_active WHERE c.is_active`)).rows;
  const codes=new Set(bindings.map(r=>r.feature_code));
  assert(roles.length&&codes.size);
  const missingByModule=new Map<string,number>();
  const missingRoles=new Map<string,string[]>();
  let planningPeriod=0;
  let certificate:{id:string;certificate:string}|undefined;
  let vendorKit:{kit:string;sku:string}|undefined;
  const profiles=[];
  // Reset only this synthetic module; no production role baseline is changed.
  const testGrant={roleCode:'PARENT',permissionCode:'matrix.fixture',moduleCode:'MATRIX_FIXTURE',isAllowed:true};
  await db.query("INSERT INTO rbac_permissions(permission_code,permission_name,module_code) VALUES($1,'Fixture permission',$2)",
    [testGrant.permissionCode,testGrant.moduleCode]);
  for(const {role_code:role} of roles){
    resetFixtureBuckets();
    const mobile=String(9100000000+profiles.length);
    const ctx=await fixtureProfile(s,role,mobile);
    const grants=(await db.query(`SELECT p.permission_code FROM roles r JOIN rbac_role_permissions m ON m.role_id=r.id
      JOIN rbac_permissions p ON p.id=m.permission_id WHERE r.role_code=$1 AND m.is_active AND p.is_active`,[role])).rows;
    const raw=new Set(grants.map(g=>g.permission_code.toLowerCase()));
    const result=await resolveProfileAccess({},ctx);
    assert(result.ok,role);
    for(const permission of result.access.permissions)assert(raw.has(permission),role+' extra grant '+permission);
    const company=['COMPANY_CEO','COMPANY_ASSOCIATE'].includes(role);
    assert.equal(result.access.isCompanyRole,company,role);
    const allCampuses=company||['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(role);
    assert.equal((await resolveProfileAccess({targetCampusId:sibling},ctx)).ok,allCampuses,role);
    assert.equal((await resolveProfileAccess({targetCampusId:foreign.campusId},ctx)).ok,false,role);
    assert.equal((await resolveProfileAccess({},{...ctx,accountId:randomUUID()})).ok,false,role);
    assert.equal((await resolveProfileAccess({},{...ctx,activeProfile:{...ctx.activeProfile,roleCode:'UNASSIGNED'}})).ok,false);
    // Fixture-only sessions avoid the interactive login limiter; handlers still resolve the real session.
    const token=randomUUID(),hash=(v:string)=>createHash('sha256').update(v).digest('hex');
    await db.query(`INSERT INTO auth_sessions(account_id,active_profile_id,access_token_hash,refresh_token_hash,expires_at,refresh_expires_at)
      VALUES($1,$2,$3,$4,now()+interval '30 minutes',now()+interval '1 hour')`,
      [ctx.accountId,ctx.activeProfile.profileId,hash(token),hash(randomUUID())]);
    const has=(code:string)=>result.access.permissions.includes(code);
    const decisions=new Map<string,number>(),campusChecks=new Set<string>();
    const profileId=ctx.activeProfile.profileId;
    const decision=async(method:string,path:string,allowed:boolean,body?:object,pattern=path.split('?')[0])=>{
      const status=allowed?200:403;
      const out=await request(path,token,body,status,method);
      decisions.set(method+' '+pattern,status);
      return out;
    };
    const canSend=has('notifications.send')||has('notifications.manage');
    for(const module of ['institution','security']){
      assert.deepEqual(await decision('GET','/v1/'+module,true),{ok:true,module,message:'ready'});
    }
    const admin=allCampuses||role==='CAMPUS_ADMIN';
    const inst='/v1/institution/',schoolAdmin=company&&(has('institution.manage')||has('access_control.manage'));
    const campusAdmin=company&&(has('campus.manage')||has('access_control.manage'))||role==='SUPER_ADMIN'&&has('campus.manage');
    const campusRead=admin&&['campus.read','campus.manage','access_control.manage'].some(has);
    await decision('POST',inst+'campus-setup',(company||['SUPER_ADMIN','CAMPUS_ADMIN'].includes(role))&&
      (has('campus.read')||has('campus.manage')),{institutionId:s.institutionId,campusId:s.campusId,action:'READ'});
    const yearRead=admin&&['masters.view','masters.manage','institution.manage','campus.manage','access_control.manage','campus.read','institution.read'].some(has);
    const yearEdit=role==='SUPER_ADMIN'&&has('masters.manage')||company&&['institution.manage','campus.manage','access_control.manage'].some(has);
    const currentYear={institutionId:s.institutionId,academicYearId:yearId};
    const targetYear='?institutionId='+s.institutionId+'&academicYearId='+yearId;
    await decision('GET',inst+'institutions',schoolAdmin||company&&has('institution.read'));
    const siteList=await decision('GET',inst+'campuses'+targetYear,campusRead);
    const postal=await decision('POST',inst+'campuses/postal',campusAdmin,{institutionId:s.institutionId,pin:'560001'});
    if(campusAdmin)assert.equal(postal.places[0].city,'Bengaluru');
    else assert(!siteList.primaryCampus);
    if(role==='CAMPUS_ADMIN'){
      assert.equal(siteList.canManage,false);
      assert.deepEqual(siteList.campuses.map((c:{campusId:string})=>c.campusId),[s.campusId]);
      for(const type of ['courses','subjects']){
        const catalog=await request('/v1/masters/catalog?type='+type+'&institutionId='+s.institutionId,token);
        assert.equal(catalog.canManage,false);
        await request('/v1/masters/catalog/upsert',token,{type,institutionId:s.institutionId,name:'Restricted',code:'LIMIT'},403);
      }
    }
    await decision('GET',inst+'campuses/course-structure'+targetYear+'&campusId='+s.campusId,
      company&&campusRead||role==='SUPER_ADMIN'&&(has('campus.read')||has('campus.manage')));
    await decision('GET',inst+'academic-years?institutionId='+s.institutionId,yearRead);
    await decision('PATCH',inst+'institutions/status',schoolAdmin,{institutionId:s.institutionId,isActive:true});
    await decision('PATCH',inst+'campuses/status',campusAdmin,{...s,isActive:true});
    if(campusAdmin){
      await request(inst+'campuses/status',token,{...s,campusId:sibling,isActive:false},200,'PATCH');
      await request(inst+'campuses/status',token,{...s,campusId:sibling,isActive:true},200,'PATCH');
    }
    await request(inst+'campuses/status',token,{...s,campusId:foreign.campusId,isActive:false},403,'PATCH');
    campusChecks.add('PATCH '+inst+'campuses/status');
    if(!schoolAdmin){
      await decision('POST',inst+'institutions/upsert',false,{institutionId:s.institutionId,code:'MATRIX',name:'Matrix'});
      await decision('POST',inst+'institutions/logo/upload',false,{institutionId:s.institutionId,mimeType:'image/png',dataBase64:'A'.repeat(32)});
    }else{
      const code='BRAND'+profiles.length;
      const {institutionId}=await school(code);
      await decision('POST',inst+'institutions/upsert',true,{institutionId,code,name:'Matrix school '+role});
      const dataBase64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const logo=await decision('POST',inst+'institutions/logo/upload',true,{institutionId,mimeType:'image/png',dataBase64});
      assert(logo.logoPath.startsWith('/uploads/institution-logos/'+institutionId+'-'));
      await unlink('.'+logo.logoPath);
    }
    const unusedCampus=randomUUID();
    if(campusAdmin)await db.query("INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,'UNUSED','Unused')",
      [unusedCampus,s.institutionId]);
    await decision('POST',inst+'campuses/upsert',campusAdmin,{...currentYear,campusId:unusedCampus,code:'UNUSED',name:'Matrix'});
    if(campusAdmin)await db.query('DELETE FROM campuses WHERE institution_id=$1 AND id=$2',[s.institutionId,unusedCampus]);
    await decision('POST',inst+'academic-years/upsert',yearEdit,{...currentYear,yearCode:'2026',displayName:'Matrix year',
      startDate:'2026-04-01',endDate:'2027-03-31',isCurrent:true});
    await decision('POST',inst+'academic-years/set-current',yearEdit,currentYear);
    const audit=admin||has('access_control.manage');
    const overrides=admin&&has('functionality.override'),rbac=admin&&has('rbac.manage');
    const security='/v1/security',software='/v1/software-capabilities';
    const mobileAdmin=['COMPANY_CEO','SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(role)&&
      (has('institution.manage')||has('access_control.manage'));
    const mobileScope={institutionId:s.institutionId};
    const endpoint=security+'/mobile-access';
    await decision('POST',endpoint,mobileAdmin,mobileScope);
    await decision('POST',endpoint,mobileAdmin,{...mobileScope,change:{days:7}});
    await request(endpoint,token,{...mobileScope,change:{days:8}},403);
    if(!company)await request(endpoint,token,{institutionId:foreign.institutionId},403);
    if(role==='SUPER_ADMIN'){
      const loginBody={mobile,password:ctx.password,installation:{id:randomUUID(),platform:'Android',
        resumeProfile:external.activeProfile.profileId}};
      const initial=await request('auth/login','',loginBody);
      assert.equal(initial.activeProfile.profileId,profileId);
      const rotated=await request('auth/refresh','',{refreshToken:initial.refreshToken});
      const list=await request(endpoint,token,mobileScope);
      const deviceId=list.devices[0].id;
      assert.equal(list.devices[0].platform,'Android');
      assert(!JSON.stringify(list).includes(loginBody.installation.id));
      const change={deviceId,blocked:true};
      await request(endpoint,token,{institutionId:foreign.institutionId,change},403);
      await request(endpoint,token,{...mobileScope,change});
      await request('auth/me/context',rotated.token,undefined,401);
      await request('auth/refresh','',{refreshToken:rotated.refreshToken},401);
      await request('auth/login','',loginBody,401);
      await request(endpoint,token,{...mobileScope,change:{deviceId,blocked:false}});
      await request('auth/refresh','',{refreshToken:rotated.refreshToken},401);
      await request('auth/login','',loginBody);
    }
    const code='STUDENT_MANAGEMENT';
    for(const prefix of [security+'/capabilities',software]){
      const legacy=prefix!==software;
      await decision('GET',prefix,company);
      for(const path of ['/registry','/dependencies'])await decision('GET',prefix+path,company);
      const health=prefix+(legacy?'':'/capabilities')+'/:capabilityCode/dependency-health';
      await decision('GET',health.replace(':capabilityCode',code),true,undefined,health);
      const effective=legacy?'effective':'effective-capabilities';
      await decision('GET',prefix+'/me/'+effective,true);
      const scope=prefix+'/institutions/:institutionId/'+effective;
      const ownSchool=await decision('GET',scope.replace(':institutionId',s.institutionId),true,undefined,scope);
      assert.equal(ownSchool.institutionId,s.institutionId);
      if(!company){
        await request(scope.replace(':institutionId',foreign.institutionId),token,undefined,403);
        for(const path of ['/software','/institution'])
          await decision('PUT',prefix+path,false,{featureCode:code,isEnabled:true});
        await decision('PUT',prefix+'/registry',false,{capabilityCode:code,capabilityName:'Students',moduleCode:'STUDENTS',allowInstitutionOverride:true});
        await decision('PUT',prefix+'/registry/feature',false,{capabilityCode:code,permissionCode:'students.view',isActive:true});
        const dep={sourceCapabilityCode:code,dependsOnCapabilityCode:'ADMISSIONS',dependencyType:'SOFT'};
        await decision('POST',prefix+'/dependencies',false,dep);
        for(const method of ['PUT','DELETE'])await decision(method,prefix+'/dependencies/'+randomUUID(),false,dep,prefix+'/dependencies/:id');
      }else{
        const capabilityCode='MATRIX_CONTROL';
        await decision('PUT',prefix+'/registry',true,{capabilityCode,capabilityName:'Matrix control',
          moduleCode:'MATRIX_CONTROL',allowInstitutionOverride:true});
        await decision('PUT',prefix+'/registry/feature',true,{capabilityCode,permissionCode:'matrix.control',
          permissionName:'Matrix control',permissionModuleCode:'MATRIX_CONTROL',isActive:true});
        await decision('PUT',prefix+'/software',true,{featureCode:capabilityCode,isEnabled:true});
        await decision('PUT',prefix+'/institution',true,{institutionId:s.institutionId,featureCode:capabilityCode,isEnabled:false});
        await decision('PUT',prefix+'/institution',true,{institutionId:s.institutionId,featureCode:capabilityCode,isEnabled:true,useProductDefault:true});
        const dep={sourceCapabilityCode:capabilityCode,dependsOnCapabilityCode:code,dependencyType:'SOFT'};
        const {dependencyId}=await decision('POST',prefix+'/dependencies',true,dep);
        const path=prefix+'/dependencies/'+dependencyId,pattern=prefix+'/dependencies/:id';
        await decision('PUT',path,true,{...dep,isActive:false},pattern);
        await decision('DELETE',path,true,{},pattern);
        if(!legacy)await decision('PUT',prefix+'/plan-mappings',true,{planCode:'MATRIX',capabilityCode,defaultEnabled:true});
      }
    }
    await decision('GET',software+'/effective/'+code,true,undefined,software+'/effective/:capabilityCode');
    await decision('GET',software+'/plan-mappings',company);
    if(!company)await decision('PUT',software+'/plan-mappings',false,{planCode:'MATRIX',capabilityCode:code,defaultEnabled:true});
    for(const path of [software+'/audit/institutions',software+'/audit/mutations',security+'/audit/access-control',
      security+'/audit/sensitive',security+'/audit/institutions'])await decision('GET',path,audit);
    for(const prefix of [security+'/rbac',security+'/rbac/software']){
      const allowed=rbac&&(company||!prefix.endsWith('/software'));
      await decision('GET',prefix+'/matrix',allowed);
      for(const suffix of ['','/reset']){
        await decision('PUT',prefix+'/role-permission'+suffix,allowed,testGrant);
        if(!allowed)continue;
        const global=prefix.endsWith('/software');
        const table=global?'rbac_role_permissions':'rbac_institution_role_permissions';
        const where=global?'':' AND g.institution_id=$2';
        const result=await db.query(`SELECT 1 FROM ${table} g JOIN roles r ON r.id=g.role_id
          JOIN rbac_permissions p ON p.id=g.permission_id WHERE p.permission_code=$1 AND r.role_code='PARENT'
          AND g.is_active${where}`,global?[testGrant.permissionCode]:[testGrant.permissionCode,s.institutionId]);
        assert.equal(result.rowCount,suffix?0:1);
        if(role!=='COMPANY_CEO')await request(prefix+'/role-permission'+suffix,token,{...testGrant,roleCode:role},403,'PUT');
      }
    }
    const matches=await decision('GET',security+'/users/search?q=PARENT',overrides);
    if(overrides)assert(!matches.accounts.some((a:{accountId:string})=>a.accountId===external.accountId||
      !allCampuses&&a.accountId===adjacentUser.accountId));
    for(const path of ['/users/overrides','/users/access-preview']){
      await decision('GET',security+path+'?accountId='+guardian.accountId,overrides);
      for(const target of [external,...allCampuses?[]:[adjacentUser]])
        await request(security+path+'?accountId='+target.accountId,token,undefined,403);
    }
    const override={permissionCode:'students.view',effect:'REVOKE'};
    await decision('PUT',security+'/users/overrides',overrides,{...override,accountId:guardian.accountId,permissionCode:testGrant.permissionCode});
    for(const target of [external,...allCampuses?[]:[adjacentUser]])
      await request(security+'/users/overrides',token,{...override,accountId:target.accountId},403,'PUT');
    const broadcast=canSend||has('notifications.broadcast'),report=has('notifications.reports.view')||has('notifications.manage');
    const editTemplate=has('notifications.templates.manage')||has('notifications.manage');
    const readTemplate=editTemplate||broadcast;
    const note=async(school:string,campus:string,recipient:string)=>{
      const id=randomUUID();
      await db.query(`INSERT INTO notifications(id,institution_id,campus_id,profile_id,title,message_body,status)
        VALUES($1,$2,$3,$4,'Matrix','Private','ACK_PENDING')`,[id,school,campus,recipient]);
      await db.query('INSERT INTO acknowledgements(institution_id,notification_id,profile_id) VALUES($1,$2,$3)',[school,id,recipient]);
      return id;
    };
    const localNote=await note(s.institutionId,s.campusId,profileId);
    const unrelated=await note(s.institutionId,s.campusId,guardian.activeProfile.profileId);
    const externalNote=await note(foreign.institutionId,foreign.campusId,external.activeProfile.profileId);
    const nearbyNote=await note(s.institutionId,sibling,adjacentUser.activeProfile.profileId);
    for(const basePath of ['/v1/notifications','/api/notifications','/v1/api/notifications','/api','/v1/api']){
      const pref=basePath+'/recipient_preferences',tpl=basePath+'/templates';
      const preferences=[{channelType:'EMAIL',isOptedIn:false}];
      await decision('POST',pref,true,{profileId,preferences});
      const self=await decision('GET',pref+'/'+profileId,true,undefined,pref+'/:userId');
      assert(self.rows.some((r:{profile_id:string})=>r.profile_id===profileId));
      for(const user of [external,...allCampuses?[]:[adjacentUser]]){
        await request(pref+'/'+user.activeProfile.profileId,token,undefined,403);
        await request(pref,token,{profileId:user.activeProfile.profileId,preferences},403);
      }
      const values={...s,templateCode:randomUUID(),templateName:'Matrix',bodyTemplate:'Only here',channelType:'IN_APP'};
      const created=await decision('POST',tpl,editTemplate,values);
      const templates=await decision('GET',tpl,readTemplate);
      const preview=await decision('POST',tpl+'/preview',readTemplate,{channelType:'IN_APP',templateId:localTemplate});
      if(readTemplate){
        assert.equal(preview.body,'Fixture only');
        for(const id of [externalTemplate,...allCampuses?[]:[adjacentTemplate]]){
          assert(!templates.rows.some((r:{id:string})=>r.id===id));
          await request(tpl+'/preview',token,{channelType:'IN_APP',templateId:id},400);
          await request(tpl,token,{...values,templateId:id},403);
        }
      }
      if(editTemplate)await request(tpl,token,{...values,templateId:created.templateId,templateName:'Edited'});
    }
    const thread=async(institutionId:string,campusId:string,active=true)=>{
      const id=randomUUID();
      await db.query(`INSERT INTO communication_threads(id,institution_id,campus_id,thread_type,target_scope,title)
        VALUES($1,$2,$3,'DIRECT','PROFILE','Test thread')`,[id,institutionId,campusId]);
      await db.query('INSERT INTO communication_thread_participants(thread_id,profile_id,is_active) VALUES($1,$2,$3)',[id,profileId,active]);
      await db.query('INSERT INTO communication_inbox(institution_id,profile_id,thread_id,unread_count) VALUES($1,$2,$3,1)',[institutionId,profileId,id]);
      return id;
    };
    const own=await thread(s.institutionId,s.campusId),revoked=await thread(s.institutionId,s.campusId,false);
    const elsewhere=await thread(foreign.institutionId,foreign.campusId),neighbor=await thread(s.institutionId,sibling);
    const inbox=['communication.view','communication.send','notifications.view','notifications.manage'].some(has);
    for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
      const check=async(method:string,path:string,allowed:boolean,body?:object)=>{
        const status=allowed?200:403;
        const out=await request(prefix+path,token,body,status,method);
        decisions.set(method+' '+prefix+path.split('?')[0],status);
        return out;
      };
      await check('GET','',true);
      await check('GET','/catalog',true);
      const events=prefix+'/inbox/events';
      const stream=await fetch(new URL(events,base),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
      try{
        assert.equal(stream.status,inbox?200:403,role+' '+events);
        if(inbox)assert.match(stream.headers.get('content-type')||'',/^text\/event-stream/);
        decisions.set('GET '+events,stream.status);
      }finally{await stream.body?.cancel();}
      await check('GET','/status',inbox);
      await check('GET','/reports',report);
      await check('GET','/health',broadcast||report);
      await check('POST','/queue/process',broadcast,{limit:1});
      await check('POST','/scenarios/run-now',allCampuses&&(has('notifications.manage')||has('communication.reminder.manage')),
        {dryRun:true,scenarioCodes:['LEAVE_PENDING_REMINDER']});
      const scheduled='2099-01-01T00:00:00Z';
      const message={title:'Test',messageBody:'Fixture only',channels:['IN_APP']};
      const send={...message,campusId:s.campusId,recipientProfileIds:[profileId],scheduledAt:scheduled};
      const batch={...message,campusIds:[s.campusId],profileIds:[profileId],scheduleAt:scheduled};
      await check('POST','/send',canSend,send);
      await check('POST','/broadcast',broadcast,batch);
      await request(prefix+'/send',token,{...send,campusId:foreign.campusId},403);
      await request(prefix+'/broadcast',token,{...batch,campusIds:[foreign.campusId]},403);
      await check('POST','/acknowledge',true,{notificationId:localNote});
      for(const notificationId of [unrelated,externalNote,nearbyNote])
        await request(prefix+'/acknowledge',token,{notificationId},403);
      await decision('GET',prefix+'/'+localNote+'/status',report||canSend,undefined,prefix+'/:id/status');
      if(report||canSend)for(const id of [externalNote,...allCampuses?[]:[nearbyNote]])
        await request(prefix+'/'+id+'/status',token,undefined,404);
      const policy={notificationCode:'DIRECT_MESSAGE',roleCode:'PARENT',policyMode:'INHERIT'};
      await check('PUT','/institution/policies',['CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN'].includes(role)&&has('notifications.policy.institution.manage'),policy);
      await check('PUT','/software/policies',company&&has('notifications.policy.software.manage'),policy);
      await check('GET','/preferences',true);
      const change=await check('PATCH','/preferences',true,{updates:[{notificationCode:'UNKNOWN_FIXTURE',enabled:true}]});
      assert.deepEqual(change.updated,[]);
      await check('GET','/institution/policies',['CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN'].includes(role)&&has('notifications.policy.institution.manage'));
      await check('GET','/software/policies',company&&has('notifications.policy.software.manage'));
      const reminders=inbox&&(has('notifications.manage')||has('communication.reminder.manage'));
      await check('GET','/reminder-rules',reminders);
      const rule={campusId:s.campusId,ruleCode:'FIXTURE_'+role,ruleName:'Matrix test',ruleType:'CUSTOM',
        targetProfileIds:[profileId],isEnabled:false};
      const saved=await check('PUT','/reminder-rules',reminders,rule);
      if(reminders){
        if(!allCampuses)await request(prefix+'/reminder-rules',token,{...rule,ruleId:siblingRule.ruleId},403,'PUT');
        await request(prefix+'/reminder-rules',token,{...rule,ruleId:saved.ruleId,targetProfileIds:[randomUUID()]},403,'PUT');
        await request(prefix+'/reminder-rules',token,{...rule,ruleId:saved.ruleId},200,'PUT');
      }
      await check('POST','/reminder-rules/run-now',reminders,{campusId:s.campusId});
      const sos={campusId:s.campusId,message:'Fixture alert',studentId:otherSchool};
      await request(prefix+'/sos/send',token,sos,403);
      if(!inbox||!has('communication.sos.send'))decisions.set('POST '+prefix+'/sos/send',403);
      else{
        await request(prefix+'/sos/send',token,{...sos,studentId:otherCampus},403);
        await request(prefix+'/sos/send',token,{...sos,studentId:undefined,targetProfileIds:[randomUUID()]},403);
      }
      const device={platform:'WEB',deviceToken:randomUUID()};
      assert.equal((await check('PUT','/device-token',true,device)).profileId,profileId);
      await check('POST','/device-token/remove',true,device);
      const list=await check('GET','/inbox',inbox);
      const summary=await check('GET','/inbox/summary',inbox);
      if(inbox){
        const visible=allCampuses?[own,neighbor]:[own];
        assert.equal(list.total,visible.length);
        assert.equal(summary.totalThreads,visible.length);
        assert.deepEqual(list.rows.map((r:{threadId:string})=>r.threadId).sort(),visible.sort());
        const alerts=await request(prefix+'/inbox?filter=all',token);
        assert.deepEqual(alerts.rows.map((r:{threadId:string})=>r.threadId).sort(),visible.sort());
        const stale=await request(prefix+'/thread/read',token,{items:[
          {threadId:own,messageId:randomUUID()},{threadId:revoked,messageId:null},{threadId:elsewhere,messageId:null},
          ...allCampuses?[]:[{threadId:neighbor,messageId:null}]]},200,'PATCH');
        assert.equal(stale.count,0);
      }
      await check('GET','/thread/messages?threadId='+own,inbox);
      await check('PATCH','/thread/read',inbox,{threadId:own});
      if(inbox){
        assert(!(await request(prefix+'/inbox?filter=pending',token)).rows.some((r:any)=>r.threadId===own));
        assert((await request(prefix+'/inbox?filter=read',token)).rows.some((r:any)=>r.threadId===own));
      }
      for(const threadId of [revoked,elsewhere,randomUUID(),...allCampuses?[]:[neighbor]]){
        await request(prefix+'/thread/messages?threadId='+threadId,token,undefined,403);
        await request(prefix+'/thread/read',token,{threadId},403,'PATCH');
      }
    }
    const unread=await db.query('SELECT thread_id FROM communication_inbox WHERE profile_id=$1 AND unread_count=1',[profileId]);
    assert.equal(unread.rowCount,inbox?3:4);
    for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
      const path=prefix+'/thread/send';
      const direct={title:'Fixture',body:'Test message',threadType:'DIRECT',campusId:s.campusId,
        targetProfileIds:[responder.activeProfile.profileId]};
      const compose=inbox&&(has('notifications.broadcast')||has('notifications.manage'));
      const sent=await decision('POST',path,compose,direct);
      if(compose){
        const recipients=await db.query('SELECT profile_id FROM notification_delivery_queue WHERE thread_id=$1 AND institution_id=$2',
          [sent.threadId,s.institutionId]);
        assert.deepEqual([...new Set(recipients.rows.map(r=>r.profile_id))],direct.targetProfileIds);
      }
      for(const campusId of [foreign.campusId,...allCampuses?[]:[sibling]])
        await request(path,token,{...direct,campusId},403);
      campusChecks.add('POST '+path);
    }
    if(inbox&&has('communication.sos.send')){
      for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
        const studentAlert=role!=='TEACHER';
        const alert=await request(prefix+'/sos/send',token,{campusId:s.campusId,message:'Fixture confidential details',
          studentId:studentAlert?sample:undefined,targetRoles:['PARENT'],
          targetProfileIds:studentAlert?[]:[responder.activeProfile.profileId]});
        const queued=await db.query(`SELECT profile_id,payload_json FROM notification_delivery_queue
          WHERE institution_id=$1 AND thread_id=$2`,[s.institutionId,alert.threadId]);
        assert.deepEqual(queued.rows.map((r:{profile_id:string})=>r.profile_id),
          [studentAlert?guardian.activeProfile.profileId:responder.activeProfile.profileId]);
        assert(!JSON.stringify(queued.rows).includes('confidential'));
        assert(!JSON.stringify(queued.rows).includes(sample));
        decisions.set('POST '+prefix+'/sos/send',200);
      }
    }
    for(const [path,permissions] of Object.entries(roots)){
      const expected=permissions.some(has)?200:403;
      await request(path,token,undefined,expected);
      await request(path+'?campusId='+foreign.campusId,token,undefined,403);
      if(!allCampuses)await request(path+'?campusId='+sibling,token,undefined,403);
      decisions.set('GET /v1/'+path,expected);
      campusChecks.add('GET /v1/'+path);
    }
    for(const key of adminPaths){
      const path=key.slice('POST /v1/'.length),split=path.lastIndexOf('/');
      const domain=path.slice(0,split),operation=path.slice(split+1);
      const module=domain==='store'?'procurement':domain==='store/assets'?'assets':domain;
      const leadership=module==='accreditation'||module==='governance';
      const managers=allCampuses||['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role);
      const allowed=domain==='fees/accounts'?has('fees.accounts.manage')&&!['PARENT','STUDENT'].includes(role):
        domain==='fees/books'?allCampuses&&has('fees.books.view'):
        domain==='fees/finance'?allCampuses&&has('fees.finance.view'):
        domain==='executive'?managers&&has('dashboard.executive.view'):
        has(module+'.view')&&(leadership?
        allCampuses||['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role):
        !['VENDOR','STUDENT','PARENT'].includes(role));
      const list=['schools','options','campuses'].includes(operation)||leadership&&operation==='list';
      const payload={...s,month:'2025-01',day:'2025-01-01'};
      if(!allowed||list){
        await request(path,token,payload,allowed?200:403);
        decisions.set(key,allowed?200:403);
      }
      if(!['schools','campuses','options'].includes(operation)&&!['fees/finance','executive'].includes(domain)){
        await request(path,token,{...payload,campusId:foreign.campusId},403);
        if(!allCampuses)await request(path,token,{...payload,campusId:sibling},403);
        campusChecks.add(key);
      }
    }
    const family=['PARENT','STUDENT'].includes(role);
    const studentId=family?randomUUID():undefined;
    if(family){
      await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name,student_mobile)
        VALUES($1,$2,$3,$4,'Matrix','Matrix Student',$5)`,[studentId,s.institutionId,s.campusId,'M'+role,role==='STUDENT'?mobile:null]);
      if(role==='PARENT')await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER',$2)",[studentId,mobile]);
    }
    const scopedBody={...s,yearId,studentId};
    const identity={institutionId:s.institutionId,profileId};
    const operator=company&&has('capability.software.manage');
    const routeContext=await decision('GET','/v1/routing/context',true);
    assert.equal(routeContext.profileId,profileId);
    assert.equal(routeContext.institutionId,s.institutionId);
    for(const path of ['routing/registry','monitoring','monitoring/compatibility','monitoring/releases','sync-telemetry'])
      await decision('GET','/v1/'+path,operator);
    if(!operator)for(const path of ['routing/servers','routing/assignments','monitoring/compatibility','monitoring/releases'])
      await decision('PUT','/v1/'+path,false,{code:'LOCAL',institutionId:s.institutionId,version:0});
    else{
      const {institutionId}=await school('ROUTE'+profiles.length);
      const code='MATRIX';
      await decision('PUT','/v1/routing/servers',true,{code,region:'Test',enabled:true});
      const assignment={institutionId,code,version:0};
      await decision('PUT','/v1/routing/assignments',true,assignment);
      await request('routing/assignments',token,assignment,409,'PUT');
      const policy=await request('monitoring/compatibility',token);
      await decision('PUT','/v1/monitoring/compatibility',true,{rules:[],version:policy.version,reason:'Fixture policy'});
      await decision('PUT','/v1/monitoring/releases',true,{platform:'android',appId:'org.example.matrix',version:0,institutionId,
        minimum:1,latest:2,percent:10,storeId:null,enabled:true,available:true,reason:'Fixture release'});
    }
    const accountView=has('users.view')||has('users.manage');
    await decision('GET','/v1/auth/roles',true);
    for(const op of ['users','users/roles','users/campuses','users/institutions','users/tenants','password/reset/approvals']){
      const allowed=op.startsWith('users')?accountView:has('users.manage');
      const out=await decision('GET','/v1/auth/'+op+'?token='+token,allowed);
      if(allowed&&op==='users/campuses')assert.deepEqual(out.campuses.map((c:{campusId:string})=>c.campusId).sort(),
        (allCampuses?[s.campusId,sibling]:[s.campusId]).sort());
      if(allowed&&!company&&out.institutions)assert(out.institutions.every((i:{institutionId:string})=>i.institutionId===s.institutionId));
    }
    if(!has('users.manage')){
      await decision('POST','/v1/auth/users/upsert',false,{institutionId:s.institutionId,mobile:'9188888811',
        roleCodes:['TEACHER'],campusIds:[s.campusId]});
      await decision('POST','/v1/auth/password/reset/approval/review',false,{requestId:randomUUID(),decision:'APPROVE'});
    }else{
      const newMobile=String(9133100000+profiles.length);
      const created=await decision('POST','/v1/auth/users/upsert',true,{institutionId:s.institutionId,mobile:newMobile,
        defaultPassword:randomUUID(),roleCodes:['TEACHER'],campusIds:[s.campusId]});
      assert.equal(created.institutionId,s.institutionId);
      const pending=await db.query(`INSERT INTO auth_password_reset_approval_requests(institution_id,account_id,mobile)
        VALUES($1,$2,$3) RETURNING id`,[s.institutionId,created.accountId,newMobile]);
      const reject={requestId:pending.rows[0].id,decision:'REJECT'};
      await decision('POST','/v1/auth/password/reset/approval/review',true,reject);
      await request('auth/password/reset/approval/review',token,reject,403);
    }
    const provision=company&&['institution.manage','campus.manage','users.manage','onboarding.manage'].every(has);
    for(const op of ['schools','templates','jobs','drafts'])await decision('GET','/v1/onboarding/'+op,provision);
    const draftPath='/v1/onboarding/drafts',draftId=randomUUID();
    await decision('POST',draftPath,provision,{requestId:draftId,revision:0,step:1,name:'Setup'});
    await decision('GET',draftPath+'/'+draftId,provision,undefined,draftPath+'/:id');
    const readiness='/v1/onboarding/schools/:id/readiness';
    await decision('GET',readiness.replace(':id',s.institutionId),provision,undefined,readiness);
    if(!provision||!has('onboarding.lifecycle.manage'))
      await decision('POST',readiness.replace(':id',s.institutionId),false,{},readiness);
    else {
      const path=readiness.replace(':id',pilotId);
      const {school}=await request(path,token);
      const change={action:'ACCEPT',item:'android',reference:'QA-456',release:school.pilot.release,version:school.version};
      const accepted=await decision('POST',path,true,change,readiness);
      assert(accepted.school.pilot.items.some((i:any)=>i.reference===change.reference));
      await request(path,token,change,409);
    }
    if(!provision){
      await decision('POST','/v1/onboarding/jobs/create',false,{});
      await decision('POST','/v1/onboarding/jobs/'+randomUUID()+'/invitation',false,{},'/v1/onboarding/jobs/:id/invitation');
    }else{
      const requestId=randomUUID();
      const form={requestId,name:'Matrix '+role,shortName:'Matrix',address:'Main Road',city:'Example',state:'Test',
        pin:'500001',adminName:'School Admin',mobile:String(9140000000+profiles.length),template:'BLANK',
        startDate:'2026-04-01',endDate:'2027-03-31'};
      const created=await decision('POST','/v1/onboarding/jobs/create',true,form);
      assert.equal((await request('onboarding/jobs/create',token,form)).replayed,true);
      const renewed=await decision('POST','/v1/onboarding/jobs/'+requestId+'/invitation',true,{},'/v1/onboarding/jobs/:id/invitation');
      assert(renewed.invitation&&renewed.invitation!==created.invitation);
    }
    const license=company&&has('licenses.manage');
    await decision('POST','/v1/licenses/list',license,{page:1,search:''});
    await decision('POST','/v1/licenses/storage',license,{institutionId:s.institutionId});
    if(!license)for(const op of ['billing','rates','generate','checkout','save'])
      await decision('POST','/v1/licenses/'+op,false,{institutionId:s.institutionId});
    else{
      const {institutionId}=await school('SUBSCRIPTION');
      await db.query("UPDATE institutions SET launch_state='LIVE' WHERE id=$1",[institutionId]);
      const contract=(op:string,data:object={})=>decision('POST','/v1/licenses/'+op,true,{institutionId,...data});
      await contract('save',{plan:'Test plan',trial:false,expiry:'2099-01-01',studentLimit:500,campusLimit:3,version:0});
      const policy={version:0,quota:10,warning:80,retention:5,upload:2,video:false};
      assert.equal((await contract('storage',{settings:policy})).settings.quota,10);
      await request('licenses/storage',token,{institutionId,settings:policy},409);
      await contract('rates',{version:0,contractVersion:1,enabled:true,setup:1000,annual:0,student:100});
      const invoice=await contract('generate');
      await request('licenses/generate',token,{institutionId},409);
      await contract('checkout',{bill:invoice.bills[0].id,expectedMode:'test'});
      assert.equal((await contract('billing')).bills.length,1);
    }
    for(const op of ['schools','options','list','issue','revoke']){
      const write=['issue','revoke'].includes(op);
      const allowed=has('invitations.manage')||!write&&has('invitations.view');
      if(!allowed||!write){
        const path='/v1/invitations/'+op;
        const out=await decision('POST',path,allowed,{...s,page:1,search:''});
        if(allowed&&op==='options'&&!allCampuses)assert(out.campuses.every((c:{id:string})=>c.id===s.campusId));
        if(!['schools','options'].includes(op)){
          for(const campusId of [foreign.campusId,...allCampuses?[]:[sibling]])await request(path,token,{...s,campusId},403);
          campusChecks.add('POST '+path);
        }
      }
    }
    for(const op of ['options','template','history','preview','confirm']){
      const path='/v1/people-import/'+op;
      const allowed=has('students.manage');
      const body={...s,kind:'students'};
      if(!allowed||!['preview','confirm'].includes(op))await decision('POST',path,allowed,body);
      if(op!=='options'){
        for(const campusId of [foreign.campusId,...allCampuses?[]:[sibling]])await request(path,token,{...body,campusId},403);
        campusChecks.add('POST '+path);
      }
    }
    const dash='/v1/dashboard',dashView=has('dashboard.view')||has('dashboard.manage');
    const dashAdmin=has('dashboard.manage')&&(admin||['PRINCIPAL','VICE_PRINCIPAL'].includes(role));
    await decision('GET',dash,dashView);
    await decision('POST',dash,dashView,identity);
    const landing=await decision('POST',dash+'/landing',dashView,{...identity,studentId});
    if(dashView&&family)assert.equal(landing.studentId,studentId);
    await decision('POST',dash+'/personal',dashView,{...identity,layout:null,revision:landing.revision||'default'});
    await decision('POST',dash+'/assignments',dashAdmin,identity);
    const assign={...identity,roleCode:'TEACHER',campusId:s.campusId,layout:null};
    await decision('POST',dash+'/assign',dashAdmin,assign);
    await request(dash+'/landing',token,{...identity,profileId:randomUUID()},403);
    if(family)await request(dash+'/landing',token,{...identity,studentId:sample},403);
    for(const campusId of [foreign.campusId,...allCampuses?[]:[sibling]]){
      await request(dash+'/landing',token,{...identity,campusId},403);
      await request(dash+'/assign',token,{...assign,campusId},403);
    }
    for(const op of ['landing','assign'])campusChecks.add('POST '+dash+'/'+op);
    const telemetry='/v1/sync-telemetry/';
    const selection={...s,profileId,role,workspace:[],ward:studentId};
    await decision('POST',telemetry+'download',true,selection);
    for(const bad of [{profileId:randomUUID()},{campusId:sibling},{...foreign},{role:'UNKNOWN'}])
      await request(telemetry+'download',token,{...selection,...bad},403);
    campusChecks.add('POST '+telemetry+'download');
    const schoolInput={...identity,known:[]};
    const projection=await decision('POST',telemetry+'school',family||role==='TEACHER',schoolInput);
    for(const group of projection.groups||[])assert.equal(group.campusId,s.campusId);
    await request(telemetry+'school',token,{...schoolInput,profileId:randomUUID()},403);
    await request(telemetry+'school',token,{...schoolInput,institutionId:foreign.institutionId},403);
    campusChecks.add('POST '+telemetry+'school');
    const device={...identity,platform:'android',maker:'other',os:32,build:1,issues:[]};
    await request(telemetry+'device',token,device,204);
    await request(telemetry+'device',token,{...device,profileId:randomUUID()},403);
    decisions.set('POST '+telemetry+'device',204);
    const privateDraft={...s,profileId,kind:'homework',action:'read'};
    await decision('POST',telemetry+'draft',has('homework.manage'),privateDraft);
    await request(telemetry+'draft',token,{...privateDraft,profileId:randomUUID()},403);
    resetFixtureBuckets();
    const academic=has('academics.view')||has('academics.manage'),editAcademic=has('academics.manage');
    const classPath='/v1/academics/',attendancePath='/v1/attendance/';
    const sectionBody={...s,courseId,academicYearId:yearId,sectionId:localClass.sectionId,sectionName:'Matrix',
      effectiveFrom:'2026-06-01',assignments:[],subjectIds:[]};
    const query='?campusId='+s.campusId+'&academicYearId='+yearId+'&courseId='+courseId+'&sectionId='+localClass.sectionId;
    for(const op of ['sections','teacher-candidates','section-assignments','section-assignments/composer',
        'course-subject-mappings','course-attendance-policy-mappings','section-attendance-policy-mappings',
        'section-assignment-roles/software','section-assignment-roles/institution']){
      await decision('GET',classPath+op+query,academic&&(!op.endsWith('/software')||company));
      if(!allCampuses&&['sections','teacher-candidates','section-assignments','section-assignments/composer','section-attendance-policy-mappings'].includes(op)){
        await request(classPath+op+query.replace(s.campusId,sibling).replace(localClass.sectionId,otherClass.sectionId),token,undefined,403);
        campusChecks.add('GET '+classPath+op);
      }
      if(op==='teacher-candidates')continue;
      const softwareRole=op.endsWith('/software');
      const schoolDefault=op.startsWith('course-')||op.endsWith('/institution');
      const allowed=editAcademic&&(!softwareRole||company)&&!(schoolDefault&&role==='CAMPUS_ADMIN');
      const roles=[{softwareRoleId:softwareRole?undefined:assignmentRole,roleCode:'MATRIX',displayName:'Matrix',roleType:'GENERAL'}];
      await decision('POST',classPath+op+'/upsert',allowed,{...sectionBody,roles,subjectIds:[matrixSubject]});
      if(allowed&&op==='section-attendance-policy-mappings'){
        for(const policyId of [siblingPolicy,foreignPolicy])
          await request(classPath+op+'/upsert',token,{...sectionBody,policyId},403);
      }
      if(!allCampuses&&op.startsWith('section')&&!op.includes('roles')){
        await request(classPath+op+'/upsert',token,{...sectionBody,campusId:sibling,sectionId:otherClass.sectionId},403);
        campusChecks.add('POST '+classPath+op+'/upsert');
      }
    }
    const yearAdmin=editAcademic&&!family;
    await decision('POST',classPath+'year-setup/options',yearAdmin,s);
    if(yearAdmin){
      const target=randomUUID(),year=2030+profiles.length;
      await db.query(`INSERT INTO institution_academic_years(id,institution_id,year_code,display_name,start_date,end_date)
        VALUES($1,$2,$3,$3,$4,$5)`,[target,s.institutionId,String(year),year+'-04-01',(year+1)+'-03-31']);
      const setup={...s,source:yearId,target,teachers:false,fees:false};
      const {id}=await decision('POST',classPath+'year-setup/preview',true,setup);
      const confirm={...setup,id,confirmed:true};
      await request(classPath+'year-setup/confirm',boardOwner,confirm,409);
      assert((await decision('POST',classPath+'year-setup/confirm',true,confirm)).completed);
    }
    if(!yearAdmin)for(const op of ['preview','confirm'])await decision('POST',classPath+'year-setup/'+op,false,
      {...s,source:yearId,target:randomUUID(),teachers:true,fees:false,confirmed:true,id:randomUUID()});
    const attend=has('attendance.view')||has('attendance.manage');
    const staffView=attend&&!family&&role!=='VENDOR';
    const classAccess=staffView&&role!=='TEACHER'&&(admin||has('attendance.manage'));
    const policy={institutionId:s.institutionId,policyName:'Test '+role,policyCode:'TEST_'+role,attendanceMode:'DAILY'};
    await decision('POST',attendancePath+'policies/upsert',role!=='CAMPUS_ADMIN'&&has('attendance.manage'),policy);
    await request(attendancePath+'policies/upsert',token,{...policy,policyId:foreignPolicy,policyCode:'OTHER'},403);
    assert.equal((await db.query('SELECT policy_name FROM attendance_policies WHERE id=$1',[foreignPolicy])).rows[0].policy_name,'Other policy');
    const changes=await decision('GET',attendancePath+'corrections',attend);
    if(attend&&(family||role==='TEACHER'))assert.equal(changes.total,0);
    const correction={sectionId:localClass.sectionId,studentId:sample,attendanceDate:'2026-06-03',requestedStatus:'ABSENT',reason:'Fixture correction'};
    const corrected=await decision('POST',attendancePath+'corrections/request',classAccess,correction);
    const correctionId=corrected.correctionRequestId||randomUUID();
    if(!classAccess)await db.query(`INSERT INTO attendance_correction_requests
      (id,institution_id,campus_id,campus_course_section_id,student_id,attendance_date,old_status,requested_status,reason)
      VALUES($1,$2,$3,$4,$5,'2026-06-03','PRESENT','ABSENT','Fixture')`,[correctionId,s.institutionId,s.campusId,localClass.sectionId,sample]);
    await decision('POST',attendancePath+'corrections/review',classAccess,{correctionRequestId:correctionId,decision:'REJECT',note:'Fixture test'});
    await db.query('DELETE FROM attendance_correction_requests WHERE id=$1',[correctionId]);
    const registerBody={campusCourseSectionId:localClass.sectionId,attendanceDate:'2026-06-03',notes:'Verify existing register',entries:[{studentId:sample,status:'PRESENT'}]};
    const canMark=has('attendance.manage')&&classAccess;
    if(canMark)for(const id of [otherCampus,otherSchool]){
      await request(attendancePath+'sessions/upsert',token,{...registerBody,entries:[{studentId:id,status:'ABSENT'}]},403);
      assert.equal((await db.query('SELECT status FROM attendance_entries WHERE session_id=$1 AND student_id=$2',
        [localClass.sessionId,sample])).rows[0].status,'PRESENT');
    }
    await decision('POST',attendancePath+'sessions/upsert',canMark,registerBody);
    const leave={studentId:studentId||sample,fromDate:'2026-06-04',toDate:'2026-06-04',reason:'Fixture leave'};
    const canRequest=family?attend:classAccess;
    const applied=await decision('POST',attendancePath+'leaves/request',canRequest,leave);
    const leaveId=applied.leaveRequestId||randomUUID();
    if(!canRequest)await db.query(`INSERT INTO student_leave_requests
      (id,institution_id,campus_id,student_id,from_date,to_date,total_days,status)
      VALUES($1,$2,$3,$4,'2026-06-04','2026-06-04',1,'PENDING')`,[leaveId,s.institutionId,s.campusId,sample]);
    await decision('POST',attendancePath+'leaves/review',canRequest,{leaveRequestId:leaveId,decision:family?'CANCEL':'REJECT',note:'Fixture test'});
    await db.query('DELETE FROM student_leave_requests WHERE id=$1',[leaveId]);
    if(!family)await decision('GET',attendancePath+'ward-summary?studentId='+sample,classAccess);
    if(!allCampuses){
      await request(attendancePath+'leaves/request',token,{...leave,studentId:otherCampus},403);
      await request(attendancePath+'corrections/request',token,{...correction,sectionId:otherClass.sectionId,studentId:otherCampus},403);
      await request(attendancePath+'sessions/upsert',token,{...registerBody,campusCourseSectionId:otherClass.sectionId},403);
      for(const op of ['leaves/request','corrections/request','sessions/upsert'])campusChecks.add('POST '+attendancePath+op);
    }
    const roster=role==='TEACHER'&&has('attendance.manage');
    await decision('GET',attendancePath+'offline-roster',roster);
    await decision('POST',attendancePath+'offline-roster',roster,{...s,profileId,versions:[]});
    await request(attendancePath+'offline-roster',token,{...s,profileId:randomUUID(),versions:[]},403);
    const attendanceOptions=await decision('GET',attendancePath+'lookups',attend);
    if(attend&&!allCampuses)assert(attendanceOptions.campuses.every((c:{id:string})=>c.id===s.campusId));
    for(const op of ['capability-status?featureCode=ATTENDANCE_TAKE','policies','policies/effective?campusCourseSectionId='+localClass.sectionId,'leaves'])
      await decision('GET',attendancePath+op,attend);
    await decision('GET',attendancePath+'compliance',staffView);
    for(const kind of ['DAILY_REGISTER','LEAVE_REPORT','STUDENT_SUMMARY']){
      const out=await decision('GET',attendancePath+'reports?reportType='+kind+'&fromDate=2026-06-01&toDate=2026-06-30',staffView);
      if(staffView&&kind==='STUDENT_SUMMARY')assert.equal(out.total,role==='TEACHER'?0:allCampuses?2:1,role);
    }
    await decision('GET',attendancePath+'sessions?campusCourseSectionId='+localClass.sectionId,classAccess);
    const entries=await decision('GET',attendancePath+'sessions/entries?sessionId='+localClass.sessionId,classAccess);
    if(classAccess)assert.equal(entries.rows.length,1);
    if(!allCampuses)await request(attendancePath+'sessions/entries?sessionId='+otherClass.sessionId,token,undefined,403);
    const wards=await decision('GET',attendancePath+'wards',true);
    assert.deepEqual(wards.rows.map((r:{studentId:string})=>r.studentId),family?[studentId]:[]);
    if(family){
      await decision('GET',attendancePath+'ward-summary?studentId='+studentId,attend);
      await request(attendancePath+'ward-summary?studentId='+sample,token,undefined,403);
    }
    const assertAction=async(path:string,body:object,allowed:boolean,scope=true)=>{
      const key='POST /v1/'+path;
      const status=allowed?200:403;
      const out=await request(path,token,body,status);
      if(scope){
        await request(path,token,{...body,campusId:foreign.campusId},403);
        if(!allCampuses)await request(path,token,{...body,campusId:sibling},403);
        campusChecks.add(key);
      }
      decisions.set(key,status);
      return out;
    };
    const chat=inbox&&has('communication.family')&&['PARENT','TEACHER'].includes(role);
    const campusList=await assertAction('family/campuses',s,chat,false);
    const conversations=await assertAction('family/rooms',s,chat);
    if(chat){
      assert.deepEqual(campusList.campuses.map((c:{id:string})=>c.id),[s.campusId]);
      assert.deepEqual(conversations.rooms,[]);
      const teacher=role==='TEACHER'?profileId:(await fixtureProfile(s,'TEACHER','9160000001')).activeProfile.profileId;
      const parent=role==='PARENT'?profileId:guardian.activeProfile.profileId;
      const child=role==='PARENT'?studentId:sample;
      if(role==='PARENT'){
        await request('family/rooms',token,{...s,studentId:sample},403);
        await request('family/rooms',token,{...s,studentId},200);
      }
      if(role==='PARENT')await db.query(`INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,campus_course_section_id)
        VALUES($1,$2,$3,$4,$5,$6)`,[child,s.institutionId,s.campusId,yearId,courseId,localClass.sectionId]);
      await db.query("UPDATE auth_profiles SET profile_type='STAFF' WHERE id=$1 AND institution_id=$2",[teacher,s.institutionId]);
      const staff=randomUUID();
      await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
        VALUES($1,$2,$3,'Tutor','Tutor Test',$4)`,[staff,s.institutionId,s.campusId,staff.slice(0,10)]);
      await db.query('INSERT INTO staff_contacts(staff_id,mobile_primary) VALUES($1,$2)',[staff,role==='TEACHER'?mobile:'9160000001']);
      await db.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,staff_id)
        VALUES($1,$2,$3,$4)`,[s.institutionId,localClass.sectionId,assignmentRole,staff]);
      const group=teacher+':'+localClass.sectionId,room=group+':'+child+':'+parent;
      const file={mime:'application/pdf',data:Buffer.from('%PDF-1.4\nFixture\n%%EOF').toString('base64')};
      const send={...s,room,file,text:'Class update'};
      const {id}=await assertAction('family/send',send,true);
      await assertAction('family/configure',{...s,room,pinned:true,muted:false,archived:false},true);
      await assertAction('family/delivered',{...s,receipts:[{room,id}]},true);
      const log=await assertAction('family/history',{...s,room},true);
      assert(log.messages.some((m:{id:string})=>m.id===id));
      assert.deepEqual((await assertAction('family/file',{...s,room,id},true)).file,file);
      await assertAction('family/read',{...s,room,ids:[id]},true);
      await assertAction('family/discussion',{...s,room:group,replies:true},role==='TEACHER');
      await request('family/file',token,{...s,room:group,id},403);
      const item={op:'chat',campusId:s.campusId,room,clientId:randomUUID(),requestId:randomUUID(),recorded:Date.now(),text:'Offline reply',replyTo:id};
      const replay={...identity,role,requestId:randomUUID(),items:[item]};
      for(let n=0;n<2;n++)assert.deepEqual((await request(telemetry+'workflows',token,replay)).accepted,[item.requestId]);
      const after=await request('family/history',token,{...s,room});
      assert.equal(after.messages.filter((m:any)=>m.clientId===item.clientId).length,1);
      if(role==='PARENT')await request(telemetry+'workflows',token,{...replay,items:[{...item,room:group,clientId:randomUUID(),replyTo:undefined}]},409);
      await db.query('DELETE FROM class_section_staff_assignments WHERE institution_id=$1 AND staff_id=$2',[s.institutionId,staff]);
      await request(telemetry+'workflows',token,{...replay,items:[{...item,clientId:randomUUID()}]},409);
      await request('family/file',token,{...s,room,id},403);
      await db.query('DELETE FROM staff WHERE institution_id=$1 AND id=$2',[s.institutionId,staff]);
      if(role==='PARENT')await db.query('DELETE FROM student_academic_details WHERE institution_id=$1 AND student_id=$2',[s.institutionId,child]);
    }
    await assertAction('family/preferences',{...s,direct:true,groups:true},chat&&conversations.alertsEditable);
    for(const op of ['discussion','history','file','read','send','configure','delivered']){
      const path='family/'+op,body={...s,room:randomUUID()};
      if(!chat)await assertAction(path,body,false);
      else await request(path,token,body,403);
    }
    const hw='/v1/homework',viewWork=has('homework.view')||has('homework.manage');
    const manageWork=!family&&has('homework.manage');
    const tutor=randomUUID();
    if(role==='TEACHER'&&manageWork){
      await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
        VALUES($1,$2,$3,'Tutor','Homework tutor',$4)`,[tutor,s.institutionId,s.campusId,tutor.slice(0,10)]);
      await db.query('INSERT INTO staff_contacts(staff_id,mobile_primary) VALUES($1,$2)',[tutor,mobile]);
      await db.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,staff_id)
        VALUES($1,$2,$3,$4)`,[s.institutionId,localClass.sectionId,assignmentRole,tutor]);
    }
    const editor={...s,action:'editor',sectionId:localClass.sectionId,date:'2026-06-06'};
    const choices=await decision('POST',hw+'/workflow',manageWork,editor);
    if(manageWork)assert(choices.students.some((x:{id:string})=>x.id===sample));
    await request(hw+'/workflow',token,{...editor,sectionId:otherClass.sectionId,campusId:s.campusId},403);
    await request(hw+'/workflow',token,{...s,action:'review',studentId:otherSchool,homeworkId:privateWork,
      attempt:null,marks:null,outcome:'Completed',feedback:''},403);
    const homeworkDraft={...s,courseId,sectionId:localClass.sectionId,academicYearId:yearId,title:'My private homeworkDraft',
      dueAt:'2026-06-05',status:'DRAFT'};
    const savedWork=await decision('POST',hw+'/upsert',manageWork,homeworkDraft);
    const workId=manageWork?savedWork.homeworkId:privateWork;
    const fixtureFile=async(id:string,visible:boolean)=>{
      const url='/uploads/homework-attachments/'+id+'-'+Date.now()+'.txt';
      await mkdir('uploads/homework-attachments',{recursive:true});
      await writeFile('.'+url,'private fixture',{flag:'wx',mode:0o600});
      try{
        await db.query('INSERT INTO homework_attachments(homework_id,file_name,file_url) VALUES($1,$2,$3)',[id,'matrix.txt',url]);
        const res=await fetch(base+'files/read',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
          body:JSON.stringify({institutionId:s.institutionId,path:url}),signal:AbortSignal.timeout(8000)});
        assert.equal(res.status,visible?200:404,role+' file');
        assert.equal(await res.text(),visible?'private fixture':'{"error":"File unavailable"}');
        assert.match(res.headers.get('cache-control')||'',/no-store/);
      }finally{
        await unlink('.'+url);
        await db.query('DELETE FROM homework_attachments WHERE homework_id=$1 AND file_url=$2',[id,url]);
      }
    };
    await fixtureFile(privateWork,false);
    const denial=await db.query(`SELECT event_status FROM audit_logs WHERE tenant_institution_id=$1
      AND actor_account_id=$2 AND actor_profile_id=$3 AND event_code='PRIVATE_FILE_READ'`,[s.institutionId,ctx.accountId,profileId]);
    assert.deepEqual(denial.rows,[{event_status:'DENIED'}]);
    if(!manageWork)decisions.set('POST /v1/files/read',404);
    await fixtureFile(neighborWork,viewWork&&allCampuses);
    if(manageWork)await fixtureFile(workId,true);
    if(manageWork)decisions.set('POST /v1/files/read',200);
    const file={fileName:'test.pdf',fileUrl:'https://example.org/test.pdf'};
    await decision('GET',hw+'/'+workId,manageWork,undefined,hw+'/:id');
    await decision('GET',hw+'/'+workId+'/read-log',manageWork,undefined,hw+'/:id/read-log');
    await decision('POST',hw+'/'+workId+'/attachments',manageWork,file,hw+'/:id/attachments');
    if(manageWork){
      await request(hw+'/upsert',token,{...homeworkDraft,homeworkId:workId,title:'Updated homeworkDraft'});
      await request(hw+'/upsert',token,{...homeworkDraft,sectionId:otherClass.sectionId},403);
    }
    for(const id of [privateWork,...allCampuses?[]:[neighborWork]]){
      await request(hw+'/'+id,token,undefined,403);
      await request(hw+'/'+id+'/read-log',token,undefined,403);
      await request(hw+'/'+id+'/attachments',token,file,403);
      await request(hw+'/upsert',token,{...homeworkDraft,homeworkId:id},403);
    }
    const workList=await decision('GET',hw,viewWork);
    await decision('GET',hw+'/lookups',viewWork);
    const month=await decision('GET',hw+'/calendar?month=2026-06',viewWork);
    const stats=await decision('GET',hw+'/analytics?fromDate=2026-06-01&toDate=2026-06-30',viewWork);
    if(viewWork){
      const expected=[...manageWork?[workId]:[],...allCampuses?[neighborWork]:[]];
      assert.deepEqual(workList.rows.map((r:{homeworkId:string})=>r.homeworkId).sort(),expected.sort());
      assert.equal(month.totals.total,expected.length);
      assert.equal(stats.summary.totalHomework,expected.length);
      if(family)await request(hw+'?studentId='+sample,token,undefined,403);
    }
    if(role==='SUPER_ADMIN'&&manageWork){
      const familyToken=(await request('auth/login','',{mobile:'9100010111',password:guardian.password})).token;
      const work={...homeworkDraft,mode:'TEXT',status:'PUBLISHED',maxMarks:10,allowResubmission:true,recipients:[sample],group:'Practice'};
      await request(hw+'/upsert',token,{...work,recipients:[otherCampus]},400);
      const published=await request(hw+'/upsert',token,work);
      const homeworkId=published.homeworkId;
      const submit={...s,homeworkId,studentId:sample,action:'submit',attempt:null,answer:'My work'};
      await request(hw+'/workflow',familyToken,{...submit,studentId:otherCampus},403);
      await request(hw+'/workflow',familyToken,submit);
      await request(hw+'/workflow',familyToken,submit,400);
      const attempt=(await request(hw+'/'+homeworkId,token)).submissions[0].submission_id;
      const review={...submit,action:'review',attempt,feedback:'Try again',marks:5,outcome:'Resubmit'};
      await request(hw+'/workflow',familyToken,review,403);
      await request(hw+'/workflow',token,{...review,marks:11},400);
      await request(hw+'/workflow',token,review);
      await request(hw+'/workflow',familyToken,{...submit,attempt});
      assert.equal((await request(hw+'/'+homeworkId,familyToken)).submissions.length,2);
      await request(hw+'/upsert',token,{...work,homeworkId,revision:1,title:'Corrected'});
      await request(hw+'/upsert',token,{...work,homeworkId,revision:1},400);
      assert.equal((await request(hw+'/'+homeworkId,token)).tracking.changes.length,1);
      const settings={mode:'CLASSROOM',completion:'FAMILY',minutes:90,reminders:true,workingDays:true,approval:false};
      await request(hw+'/workflow',token,{...s,action:'settings',settings});
      const future=new Date(Date.now()+86400000).toISOString();
      for(const mode of ['PRACTICE','CLASSROOM','TEXT']){
        for(const dueAt of [null,future]){
          const data={...work,mode,dueAt};
          const item=await request(hw+'/upsert',token,data);
          const key=item.homeworkId;
          const info=(await request(hw+'/'+key,familyToken)).homework;
          assert.equal(info.submission_mode,mode);
          assert.equal(Boolean(info.due_at),Boolean(dueAt));
          const reminders=()=>db.query("SELECT FROM homework_reminders WHERE homework_id=$1 AND is_active AND status='PENDING'",[key]);
          assert.equal((await reminders()).rowCount,dueAt&&mode!=='PRACTICE'?2:0);
          await request(hw+'/workflow',familyToken,{...submit,homeworkId:key,answer:mode==='CLASSROOM'?'':'Done'},mode==='PRACTICE'?403:200);
          if(mode!=='PRACTICE')assert.equal((await request(hw+'/'+key,token)).submissions[0].is_late,false);
          if(dueAt){
            await request(hw+'/upsert',token,{...data,homeworkId:key,dueAt:null});
            assert.equal((await reminders()).rowCount,0);
          }else{
            const close={...s,action:'close',homeworkId:key,revision:item.revision};
            await request(hw+'/workflow',familyToken,close,403);
            await request(hw+'/workflow',token,{...close,revision:item.revision+1},400);
            await request(hw+'/workflow',token,close);
            assert.equal((await request(hw+'/'+key,familyToken)).homework.status,'CLOSED');
          }
          await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=$2',[s.institutionId,key]);
        }
      }
      console.log('Three homework types with and without deadlines passed');
      const scheduled=await request(hw+'/upsert',token,{...work,dueAt:new Date(Date.now()+86400000).toISOString(),
        publishAt:new Date(Date.now()+3600000).toISOString()});
      await request(hw+'/'+scheduled.homeworkId,familyToken,undefined,403);
      await db.query("UPDATE homework SET publish_at=now()-interval '1 minute' WHERE institution_id=$1 AND id=$2",[s.institutionId,scheduled.homeworkId]);
      const {processHomework}=await import('../src/services/homework-jobs.js');
      await processHomework(2);
      assert.equal((await request(hw+'/'+scheduled.homeworkId,familyToken)).homework.status,'PUBLISHED');
      await db.query("UPDATE homework_reminders SET scheduled_at=now() WHERE homework_id=$1 AND reminder_type='BEFORE'",[scheduled.homeworkId]);
      await processHomework(2);
      assert.equal((await db.query("SELECT FROM homework_reminders WHERE homework_id=$1 AND status='SENT'",[scheduled.homeworkId])).rowCount,1);
      const second=randomUUID();
      await db.query(`INSERT INTO campus_course_sections(id,campus_id,course_id,section_name,campus_course_offering_id)
        SELECT $1,campus_id,course_id,'Second',campus_course_offering_id FROM campus_course_sections WHERE id=$2`,[second,localClass.sectionId]);
      const draft=await request(hw+'/upsert',token,homeworkDraft);
      await request(hw+'/'+draft.homeworkId+'/attachments',token,{...s,fileName:'practice.txt',fileDataUrl:'data:text/plain;base64,YWJj'});
      const copies=await request(hw+'/upsert',token,{...homeworkDraft,homeworkId:draft.homeworkId,sections:[second],status:'PUBLISHED'});
      assert.equal(copies.ids.length,2);
      assert.equal((await request(hw+'/'+copies.ids[1],token)).attachments.length,1);
      await request(hw+'/'+copies.ids[1],familyToken,undefined,403);
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=ANY($2::uuid[])',[s.institutionId,[scheduled.homeworkId,...copies.ids]]);
      await db.query('DELETE FROM campus_course_sections WHERE id=$1 AND campus_id=$2',[second,s.campusId]);
      const upload=await request(hw+'/upsert',token,{...work,mode:'FILE'});
      await request(hw+'/workflow',familyToken,{...submit,homeworkId:upload.homeworkId,answer:'',
        filename:'answer.pdf',file:'data:application/pdf;base64,'+Buffer.from('%PDF-1.4\nAnswer\n%%EOF').toString('base64')});
      const path=(await request(hw+'/'+upload.homeworkId,token)).submissions[0].submission_file_url;
      const download=async()=>fetch(base+'files/read',{method:'POST',headers:{Authorization:'Bearer '+familyToken,'Content-Type':'application/json'},
        body:JSON.stringify({institutionId:s.institutionId,path})});
      assert.equal(await (await download()).text(),'%PDF-1.4\nAnswer\n%%EOF');
      await db.query('UPDATE student_academic_details SET is_current=false WHERE institution_id=$1 AND student_id=$2',[s.institutionId,sample]);
      assert.equal((await download()).status,404);
      await db.query('UPDATE student_academic_details SET is_current=true WHERE institution_id=$1 AND student_id=$2',[s.institutionId,sample]);
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=$2',[s.institutionId,upload.homeworkId]);
      await db.query('DELETE FROM homework_settings WHERE institution_id=$1',[s.institutionId]);
      console.log('Homework targeting, submissions, reviews, files, history, scheduling and reminders passed');
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=$2',[s.institutionId,homeworkId]);
    }
    if(role==='TEACHER'&&manageWork){
      const policy={...s,action:'settings',settings:{mode:'TEXT',completion:'TEACHER',minutes:120,workingDays:true,reminders:false,approval:true}};
      await request(hw+'/workflow',token,policy,403);
      await request(hw+'/workflow',boardOwner,policy);
      const pending=await request(hw+'/upsert',token,{...homeworkDraft,status:'PUBLISHED'});
      assert.equal(pending.pendingApproval,true);
      const authorized=await request(hw+'/upsert',boardOwner,{...homeworkDraft,homeworkId:pending.homeworkId,status:'PUBLISHED',revision:1});
      assert.equal(authorized.pendingApproval,false);
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=$2',[s.institutionId,pending.homeworkId]);
      await db.query('DELETE FROM homework_settings WHERE institution_id=$1',[s.institutionId]);
      console.log('Homework approval passed');
      const fileWork=await request(hw+'/upsert',token,{...homeworkDraft,status:'PUBLISHED',mode:'FILE',dueAt:null});
      const parentToken=(await request('auth/login','',{mobile:'9100010111',password:guardian.password})).token;
      const pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4\nAnswer\n%%EOF').toString('base64');
      await request(hw+'/workflow',parentToken,{...s,homeworkId:fileWork.homeworkId,studentId:sample,action:'submit',
        attempt:null,answer:'',filename:'answer.pdf',file:pdf});
      const attemptFile=(await request(hw+'/'+fileWork.homeworkId,token)).submissions[0];
      const answer={campusId:s.campusId,homeworkId:fileWork.homeworkId,studentId:sample,submissionId:attemptFile.submission_id,
        version:attemptFile.attempt_version,revision:fileWork.revision};
      const retrieve=(changes:object,status=403)=>request(telemetry+'school',token,{institutionId:s.institutionId,
        profileId,known:[],extended:true,interactive:true,answer:{...answer,...changes}},status);
      await retrieve({});
      await db.query("UPDATE auth_sessions SET installation_hash=$1,mobile_platform='Android' WHERE access_token_hash=$2 AND active_profile_id=$3",[hash(randomUUID()),hash(token),profileId]);
      assert.equal((await retrieve({},200)).media,pdf);
      await retrieve({studentId:randomUUID()});
      await retrieve({campusId:randomUUID()});
      await retrieve({revision:answer.revision+1});
      await db.query('UPDATE auth_sessions SET installation_hash=NULL,mobile_platform=NULL WHERE access_token_hash=$1',[hash(token)]);
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=$2',[s.institutionId,fileWork.homeworkId]);
      console.log('Teacher answer authorization passed');
      const parallel=randomUUID(),jobId=randomUUID();
      await db.query(`INSERT INTO campus_course_sections(id,campus_id,course_id,section_name,campus_course_offering_id)
        SELECT $1,campus_id,course_id,'Parallel',campus_course_offering_id FROM campus_course_sections WHERE id=$2`,[parallel,localClass.sectionId]);
      const file={fileName:'reading.txt',fileDataUrl:'data:text/plain;base64,YWJj'};
      const assignment={title:'Scheduled '+jobId,courseId,academicYearId:yearId,sectionId:localClass.sectionId,
        sections:[parallel],publishAt:new Date(Date.now()+3600000).toISOString(),dueAt:null,attachments:[file]};
      const publish=(changes:object={},status=200)=>request(telemetry+'workflows',token,{...identity,role,requestId:jobId,
        items:[{op:'publishWork',requestId:jobId,campusId:s.campusId,recorded:stamp,assignment:{...assignment,...changes}}]},status);
      const stamp=Date.now();
      const created=await request(hw+'/upsert',token,{...homeworkDraft,status:'PUBLISHED',mode:'CLASSROOM',dueAt:null});
      const project=async(actor:typeof result.access)=>{
        const rows=await teacherHomework(db,s.institutionId,s.campusId,[localClass.sectionId],undefined,actor);
        return rows.find(row=>row.id===created.homeworkId) as {editor?:{profileId:string};review?:{roster:{id:string}[];submissions:{feedback_text:string}[]}};
      };
      const own=await project(result.access);
      assert.equal(own.editor?.profileId,profileId);
      assert.deepEqual(own.review?.roster.map(r=>r.id),[sample]);
      const other=await project({...result.access,profileId:randomUUID()});
      assert(!other.editor&&!other.review);
      const grade=(requestId:string,studentId:string,status=200)=>request(telemetry+'workflows',token,{...identity,role,requestId,
        items:[{op:'homework',requestId,campusId:s.campusId,recorded:stamp,studentId,homeworkId:created.homeworkId,
          revision:created.revision,attempt:null,version:null,change:{action:'review',feedback:'Well done',marks:null,outcome:'Completed'}}]},status);
      await grade(randomUUID(),otherCampus,409);
      const gradeId=randomUUID();
      await grade(gradeId,sample);
      await grade(gradeId,sample);
      await grade(randomUUID(),sample,409);
      assert.equal((await project(result.access)).review?.submissions[0]?.feedback_text,'Well done');
      const edit={homeworkId:created.homeworkId,revision:created.revision,mode:'CLASSROOM',title:'Offline correction',
        sectionId:localClass.sectionId,courseId,academicYearId:yearId,dueAt:null,attachments:[file]};
      const correct=(requestId:string,changes:object={},status=200)=>request(telemetry+'workflows',token,{...identity,role,requestId,
        items:[{op:'publishWork',requestId,campusId:s.campusId,recorded:stamp,assignment:{...edit,...changes}}]},status);
      await correct(randomUUID(),{revision:undefined},400);
      await correct(randomUUID(),{homeworkId:privateWork},409);
      const correction=randomUUID();
      await correct(correction);
      await correct(correction);
      await correct(randomUUID(),{},409);
      const corrected=await request(hw+'/'+created.homeworkId,token);
      assert.equal(corrected.homework.title,edit.title);
      assert.equal(corrected.attachments.length,1);
      assert.equal(corrected.homework.revision,created.revision+1);
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=$2',[s.institutionId,created.homeworkId]);
      const publications=()=>db.query(`SELECT h.id,h.status,h.publish_at,count(f.id)::int AS files FROM homework h
        LEFT JOIN homework_attachments f ON f.homework_id=h.id AND f.is_active
        WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.title=$3 GROUP BY h.id`,[s.institutionId,s.campusId,assignment.title]);
      await publish({attachments:[{...file,fileUrl:'https://example.invalid'}]},400);
      await publish({attachments:Array(9).fill(file)},400);
      await publish({publishAt:new Date(stamp-60000).toISOString()},409);
      await publish({},409);
      assert.equal((await publications()).rowCount,0);
      await db.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,staff_id)
        VALUES($1,$2,$3,$4)`,[s.institutionId,parallel,assignmentRole,tutor]);
      await publish();
      await publish();
      await publish({title:'Changed'},409);
      const scheduledRows=(await publications()).rows;
      assert.equal(scheduledRows.length,2);
      assert(scheduledRows.every(row=>row.files===1&&row.status==='DRAFT'&&row.publish_at.toISOString()===assignment.publishAt));
      await db.query('DELETE FROM homework WHERE institution_id=$1 AND id=ANY($2::uuid[])',[s.institutionId,scheduledRows.map(row=>row.id)]);
      await db.query('DELETE FROM class_section_staff_assignments WHERE institution_id=$1 AND staff_id=$2 AND campus_course_section_id=$3',[s.institutionId,tutor,parallel]);
      await db.query('DELETE FROM campus_course_sections WHERE id=$1 AND campus_id=$2',[parallel,s.campusId]);
      console.log('Offline homework attachment, atomic section authorization, scheduling and replay passed');
      await db.query('DELETE FROM class_section_staff_assignments WHERE institution_id=$1 AND staff_id=$2',[s.institutionId,tutor]);
      await db.query('DELETE FROM staff WHERE institution_id=$1 AND id=$2',[s.institutionId,tutor]);
      await request(hw+'/workflow',token,editor,403);
    }
    resetFixtureBuckets();
    const vendor=role==='VENDOR',internal=!family&&!vendor;
    await decision('POST','/v1/bot/ask',roots.bot.some(has),{message:'hello'});
    const action=(path:string,grant:boolean,details:object={})=>decision('POST','/v1/'+path,grant,{...s,...details});
    const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
    const ticket={title:'Transport question',department:'Transport',message:'Please confirm the stop',priority:'Normal',studentId};
    const batch={...identity,role,requestId:randomUUID(),items:[{...ticket,op:'ticket',campusId:s.campusId,requestId:randomUUID(),recorded:Date.now()}]};
    const ticketView=has('support.ticket.view'),createTicket=ticketView&&has('support.create');
    if(company||createTicket){
      const synced=await decision('POST',telemetry+'workflows',!company,batch);
      if(!company){
        assert.deepEqual(synced.accepted,[batch.items[0].requestId]);
        assert.deepEqual((await request(telemetry+'workflows',token,batch)).accepted,synced.accepted);
      }
    }else{
      const rejected=await request(telemetry+'workflows',token,batch,409);
      const id=batch.items[0].requestId;
      assert.deepEqual(rejected.accepted,[]);
      assert.deepEqual(rejected.review,[id]);
      assert.deepEqual(rejected.reasons,{[id]:'access'});
      decisions.set('POST '+telemetry+'workflows',409);
    }
    await request(telemetry+'workflows',token,{...batch,profileId:randomUUID()},403);
    if(ticketView){
      const support=(op:string,grant:boolean,details:object={})=>action('support/'+op,grant,{studentId,...details});
      await support('list',true);
      const created=await support('create',createTicket,ticket);
      if(createTicket){
        const id=created.id;
        const details=await support('detail',true,{id});
        assert.equal(details.ticket.own,true);
        let revision=details.ticket.revision;
        const update=async(op:string,grant:boolean,extra:object={})=>{
          const result=await support(op,grant,{id,revision,message:'Fixture update',...extra});
          if(grant)revision=result.revision;
        };
        await update('reply',has('support.update'));
        await update('escalate',true);
        const agent=internal&&(has('support.ticket.manage')||has('support.queue.transport'));
        if(!agent){
          await update('claim',false);
          await update('route',false,{department:'General'});
          await update('resolve',false);
        }else{
          const other=await db.query(`INSERT INTO support_cases(institution_id,campus_id,requester,title,department,priority,due)
            SELECT institution_id,campus_id,$2,title,department,priority,due FROM support_cases WHERE id=$1 RETURNING id`,
            [id,responder.accountId]);
          const assigned=other.rows[0].id;
          const claim=await support('claim',true,{id:assigned,revision:0});
          await support('resolve',true,{id:assigned,revision:claim.revision,message:'Resolved'});
          const next=await db.query(`INSERT INTO support_cases(institution_id,campus_id,requester,title,department,priority,due)
            SELECT institution_id,campus_id,$2,title,department,priority,due FROM support_cases WHERE id=$1 RETURNING id`,
            [id,responder.accountId]);
          const routed=next.rows[0].id;
          await support('claim',true,{id:routed,revision:0});
          await support('route',true,{id:routed,revision:1,department:'General',message:'Reassign'});
        }
        for(const op of ['reopen','rate']){
          await db.query("UPDATE support_cases SET state='Resolved',resolved_at=now() WHERE institution_id=$1 AND id=$2",[s.institutionId,id]);
          await update(op,true,{rating:5});
        }
        if(family)await request('support/detail',token,{...s,studentId:sample,id},403);
      }
    }
    const givingManager=has('giving.view')&&has('giving.manage')&&(admin||['PRINCIPAL','ALUMNI_COORDINATOR'].includes(role));
    if(!givingManager)for(const op of ['checkout','check'])await assertAction('giving/'+op,{...s,id:randomUUID(),pledgeId:randomUUID()},false);
    if(givingManager){
      const give=(op:string,grant:boolean,details:object={})=>action('giving/'+op,grant,details);
      const {id}=await give('create',true,{kind:'Donation',title:'Matrix '+role,purpose:'Library books',goal:10000,deadline:'2099-01-01'});
      const donor=(await give('donor',true,{kind:'Individual',label:'Donor '+role})).id;
      for(const op of ['list','donors','detail','contributions'])await give(op,true,{id});
      const pledge=()=>give('pledge',true,{id,amount:1000,donor});
      await give('cancel',true,{id,pledgeId:(await pledge()).id});
      const pledgeId=(await pledge()).id;
      const collect=has('fees.collect');
      await give('receive',collect,{id,pledgeId,method:'Cash',amount:1000,reference:'MATRIX-'+role});
      await give('receipt',collect,{id,pledgeId});
      await give('impact',true,{id,day:today,outcome:'Purchased books',beneficiaries:1});
      if(!collect)for(const op of ['publish','unpublish','checkout','check'])await give(op,false,{id,pledgeId});
      for(const op of ['refund','payout','approve','reject','retry','recheck']){
        const right=op==='recheck'?'fees.reconcile':['refund','payout'].includes(op)?'fees.refund':'fees.refund.approve';
        if(!collect||!has(right))await give(op,false,{id,pledgeId});
      }
      for(const op of ['expense','reviewSpend','paySpend','certify']){
        const approval=['reviewSpend','certify'].includes(op);
        if(!allCampuses||!has('fees.books.view')||!has(approval?'fees.books.approve':'fees.books.manage'))
          await give(op,false,{id});
      }
      if(!has('fees.discount.request'))for(const op of ['award','invoices','students','grant'])await give(op,false,{id});
      resetFixtureBuckets();
      const ownerGiving=(op:string,data:object)=>request('giving/'+op,boardOwner,{...s,id,...data});
      if(collect){
        await give('publish',true,{id});
        await give('unpublish',true,{id});
        const online=(await pledge()).id;
        await give('checkout',true,{id,pledgeId:online});
        await give('check',true,{id,pledgeId:online});
        if(has('fees.reconcile')){
          assert.equal((await db.query(`UPDATE giving_payments SET status='Review' WHERE institution_id=$1 AND campus_id=$2
            AND pledge=$3 AND status='Pending'`,[s.institutionId,s.campusId,online])).rowCount,1);
          await give('recheck',true,{id,pledgeId:online,reason:'Check payment status'});
        }
        if(has('fees.refund')){
          const refund={id,pledgeId,reason:'Donor request'};
          const {id:control}=await give('refund',true,refund);
          if(has('fees.refund.approve')){
            await give('approve',false,{id,control});
            await give('retry',false,{id,control});
            await ownerGiving('reject',{control});
            const second=await ownerGiving('refund',refund);
            await give('reject',true,{id,control:second.id});
            const final=await ownerGiving('refund',refund);
            await give('approve',true,{id,control:final.id});
            await give('payout',true,{id,control:final.id,reference:'REF-'+role});
          }else{
            await ownerGiving('approve',{control});
            await give('payout',true,{id,control,reference:'REF-'+role});
          }
          assert((await give('receipt',true,{id,pledgeId})).receipt.refunded);
        }
      }
      resetFixtureBuckets();
      const sponsor=await ownerGiving('donor',{kind:'Organization',label:'Sponsor '+role});
      const funds=await ownerGiving('pledge',{amount:3000,donor:sponsor.id});
      await ownerGiving('receive',{pledgeId:funds.id,method:'Cash',amount:3000,reference:'FUND-'+role});
      const spend={id,amount:100,purpose:'Library supplies',vendor:'Book store',category:'Other',bill:'GIVE-'+role};
      const canSpend=allCampuses&&has('fees.books.manage')&&has('fees.books.view');
      const canReview=allCampuses&&has('fees.books.approve')&&has('fees.books.view');
      if(canSpend)await give('expense',true,{...spend,bill:'PENDING-'+role});
      const {id:billId}=await ownerGiving('expense',spend);
      const review={id,billId,decision:'Approved',reason:'Verified'};
      if(canReview)await give('reviewSpend',true,review);
      else await request('giving/reviewSpend',token,{...s,...review},403);
      if(canReview){
        await give('paySpend',true,{id,billId,method:'Cash',reference:'SPEND-'+role,amount:100});
        const cert=await give('certify',true,{id});
        certificate={id,certificate:cert.id};
      }else if(!certificate){
        const reviewer=await login(s,'SUPER_ADMIN','9177700001');
        await request('giving/reviewSpend',reviewer,{...s,...review});
        await ownerGiving('paySpend',{billId,method:'Cash',reference:'SPEND-'+role,amount:100});
        certificate={id,certificate:(await ownerGiving('certify',{})).id};
      }
      if(certificate){
        await give('certificate',true,certificate);
        const other=await ownerGiving('create',{kind:'Donation',title:'Other '+role,purpose:'Books',goal:2000,deadline:'2099-01-01'});
        await request('giving/certificate',token,{...s,id:other.id,certificate:certificate.certificate},403);
      }
      if(collect&&has('fees.discount.request')){
        const scholarship=(await give('create',true,{kind:'Scholarship',title:'Study '+role,purpose:'Materials',goal:5000,deadline:'2099-01-01'})).id;
        const gift=await give('pledge',true,{id:scholarship,amount:1000,donor});
        await give('receive',true,{id:scholarship,pledgeId:gift.id,method:'Cash',amount:1000,reference:'STUDY-'+role});
        const plan=await request('fees/plan',boardOwner,{...s,yearId,name:'Scholarship '+role,due:'2027-01-01',components:[{name:'Course',amount:500}]});
        const invoice=await request('fees/issue',boardOwner,{...s,yearId,plan:plan.id,student:sample});
        await give('invoices',true,{id:scholarship,yearId});
        await give('award',true,{id:scholarship,yearId,invoice:invoice.id,amount:100});
        await give('students',canSpend,{id:scholarship});
        await give('grant',canSpend,{id:scholarship,amount:100,student:sample,purpose:'Books',bill:'GRANT-'+role});
      }
      await give('close',true,{id});
      resetFixtureBuckets();
    }
    if(internal&&has('facilities.view')){
      const manage=has('facilities.manage');
      const facility=(op:string,details:object,grant=manage)=>action('facilities/'+op,grant,details);
      const title='Matrix repair',location='Library';
      const {id}=await facility('report',{title,location,priority:'Normal',details:'Fixture report'},true);
      const list=await facility('read',{tab:'orders'},true);
      assert(list.rows.some((r:{id:string})=>r.id===id));
      assert.equal((await facility('history',{id},true)).events.length,1);
      const due='2099-06-01';
      const contract=await facility('contract',{reference:'REF-'+role,vendor:'Supplier',coverage:'Repairs',starts:today,expires:due,amount:0});
      const schedule={technician,due,contract:contract.id};
      const plan=await facility('plan',{...schedule,title,location,frequency:1});
      await facility('stop',{id:plan.id||randomUUID()});
      await facility('assign',{id,version:1,...schedule});
      await facility('progress',{id,version:manage?2:1,state:manage?'In progress':'Cancelled',note:'Fixture'});
      if(manage){
        await facility('progress',{id,version:3,state:'Completed',note:'Fixture'});
        await facility('progress',{id,version:4,state:'Closed',note:'Fixture'});
      }
      await facility('expense',{id,version:5,day:today,vendor:'Supplier',bill:'TEST-'+role,amount:100},
        manage&&allCampuses&&has('fees.books.view')&&has('fees.books.manage'));
    }
    if(has('visitor.view')&&!vendor&&role!=='STUDENT'){
      const visit=(op:string,grant:boolean,details:object={})=>action('visitor/'+op,grant,{studentId,...details});
      const manage=internal&&has('visitor.manage'),alert=internal&&has('visitor.alert');
      await visit('gate',manage,{name:'Gate '+role,earliest:'07:00'});
      await visit('sign',manage,{gate});
      await visit('alert',alert,{kind:'Other',location:'Library',confirmed:true});
      const list=await visit('list',true);
      await visit('resolve',alert,{id:list.incidents?.[0]?.id||randomUUID(),confirmed:true});
      const register=family?has('pickup.request'):has('visitor.register');
      const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
      await visit('request',register,{gate,kind:family?'Pickup':'Meeting',person:'Visitor',host:'Office',purpose:'Test',
        starts:tomorrow+'T05:00:00Z',expires:tomorrow+'T06:00:00Z'});
      if(register){
        const row=(await db.query('SELECT id,code FROM visitor_passes WHERE institution_id=$1 AND campus_id=$2 AND creator=$3',
          [s.institutionId,s.campusId,profileId])).rows[0];
        await visit('history',true,{id:row.id});
        await visit('scan',internal&&has('visitor.gate'),{code:row.code});
        await db.query("UPDATE visitor_passes SET state='Approved' WHERE id=$1",[row.id]);
        await visit('pass',true,{id:row.id});
        await visit('change',true,{id:row.id,state:'Cancelled',version:1,confirmed:true});
      }else if(!has('visitor.gate'))await visit('scan',false,{code:randomUUID()});
    }
    if(has('hostel.view')){
      const manage=!family&&has('hostel.manage'),warden=role==='HOSTEL_WARDEN';
      const building=randomUUID();
      await db.query('INSERT INTO hostel_buildings(id,institution_id,campus_id,name,warden) VALUES($1,$2,$3,$4,$5)',
        [building,s.institutionId,s.campusId,role,warden?profileId:null]);
      const hostel=(op:string,grant:boolean,details:object={})=>action('hostel/'+op,grant,{studentId,building,...details});
      await hostel('building',manage&&!warden,{id:building,name:'Block '+role});
      await hostel('list',true,{building:undefined});
      await hostel('search',manage,{q:'Matrix'});
      const room=(await hostel('room',manage,{name:'101',beds:2})).id;
      await hostel('menu',manage,{date:today,slot:'Lunch',menu:'Lunch'});
      await hostel('maintenance',manage,{room,maintenance:false});
      await hostel('log',!family&&has('hostel.supervise'),{kind:'Round',outcome:'Clear'});
      const stay=(await hostel('allocate',manage,{room,student:sample,bed:1,plan:'Standard'})).id;
      if(manage){
        const mark={stay,date:today,slot:'Morning',status:'Present'};
        const canMark=has('hostel.attendance.view')&&has('hostel.attendance.manage');
        await hostel('mark',canMark,mark);
        if(canMark){
          await request('hostel/mark',token,{...s,building,...mark},409);
          await db.query('DELETE FROM hostel_marks WHERE institution_id=$1 AND campus_id=$2 AND stay=$3',[s.institutionId,s.campusId,stay]);
        }
        await hostel('request',false,{stay});
        const outing=await db.query(`INSERT INTO hostel_outings(institution_id,campus_id,requested_by,stay,purpose,departure,due)
          VALUES($1,$2,$3,$4,'Appointment',now(),now()+interval '2 hours') RETURNING id`,
          [s.institutionId,s.campusId,responder.accountId,stay]);
        const decline={id:outing.rows[0].id,state:'Declined'};
        await hostel('change',has('hostel.supervise'),decline);
        if(!has('hostel.supervise'))await request('hostel/change',boardOwner,{...s,building,...decline});
        await hostel('vacate',true,{stay});
      }else{
        const setup={...s,building};
        const {id:roomId}=await request('hostel/room',boardOwner,{...setup,name:'201',beds:2});
        const {id:resident}=await request('hostel/allocate',boardOwner,{...setup,room:roomId,student:studentId||sample,bed:1,plan:'Standard'});
        await hostel('vacate',false,{stay:resident});
        await hostel('mark',false,{stay:resident,date:today,slot:'Morning',status:'Present'});
        const allowed=role==='PARENT'&&has('hostel.request');
        const outing=await hostel('request',allowed,{stay:resident,purpose:'Home visit',
          departure:new Date().toISOString(),due:new Date(Date.now()+7200000).toISOString()});
        await hostel('change',allowed,{id:outing.id||randomUUID(),state:'Cancelled'});
        await request('hostel/vacate',boardOwner,{...setup,stay:resident});
      }
    }
    for(const op of ['read','calendar'])await action('timetable/'+op,has('timetable.view'),
      {...scopedBody,manage:false,...op==='read'?{start:'2026-06-01'}:{}});
    if(!has('timetable.manage'))for(const op of ['generate','recommend','teacherHours'])
      await action('timetable/'+op,false,{...scopedBody,manage:true});
    resetFixtureBuckets();
    const purchasing=internal&&has('procurement.view'),assets=internal&&has('assets.view');
    const store=has('store.view')&&(!vendor||has('store.fulfil'));
    const stockRights:Record<string,boolean>={
      product:has('procurement.manage'),order:has('procurement.manage'),review:has('procurement.approve'),
      invoice:allCampuses&&has('procurement.invoice')&&has('fees.books.manage')&&has('fees.books.view'),
      receive:has('procurement.stock'),issue:has('procurement.stock'),damage:has('procurement.damage'),
      dispatch:has('procurement.transfer'),accept:has('procurement.transfer'),cancel:has('procurement.transfer')
    };
    for(const [op,grant] of Object.entries(stockRights))
      if(!purchasing||!grant)await assertAction('store/'+op,s,false);
    await assertAction('store/read',{...s,tab:'stock',q:'',page:0},purchasing);
    for(const op of ['read','rounds'])await assertAction('store/assets/'+op,s,assets);
    for(const op of ['register','custody','service','start','observe','finish','history','report']){
      const grant=['history','report'].includes(op)||has(['start','observe','finish'].includes(op)?'assets.verify':'assets.manage');
      if(!assets||!grant)await assertAction('store/assets/'+op,s,false);
    }
    for(const op of ['schools','options','wards','read','create','preview','allocate','handover','return','vendor']){
      const lookup=['schools','wards','options'].includes(op);
      const allowed=store&&(lookup||op==='read'||(op==='handover'?vendor||internal&&has('store.distribute'):
        internal&&has(op==='vendor'?'store.vendors':op==='return'?'store.returns':'store.manage')));
      if(!allowed||lookup||op==='read'){
        const path='store/distribution/'+op;
        const out=await assertAction(path,scopedBody,allowed,!lookup);
        if(allowed&&family&&op==='wards')assert.deepEqual(out.wards.map((w:{studentId:string})=>w.studentId),[studentId]);
        if(allowed&&family&&(op==='options'||op==='read'))for(const id of [sample,otherSchool,otherCampus])
          await request(path,token,{...scopedBody,studentId:id},403);
      }
    }
    resetFixtureBuckets();
    if(vendor&&has('store.fulfil')){
      assert(vendorKit);
      const {kit,sku}=vendorKit;
      await db.query("UPDATE auth_profiles SET profile_type='STAFF' WHERE id=$1 AND institution_id=$2",[profileId,s.institutionId]);
      const scope={...s,yearId,kit};
      const assign=(vendor:string|null)=>request('store/distribution/vendor',boardOwner,{...scope,vendor});
      await assign(profileId);
      const rows=async()=>(await request('store/distribution/read',token,scope)).rows;
      const [allocation]=await rows();
      assert(allocation&&!allocation.student&&!allocation.admission);
      const delivery={...s,yearId,id:allocation.id,version:allocation.version,lines:[{sku,quantity:1}]};
      await assertAction('store/distribution/handover',delivery,true);
      const version=(await rows())[0].version;
      await assign(null);
      assert.deepEqual(await rows(),[]);
      await request('store/distribution/handover',token,{...delivery,version},409);
    }
    const linked=await assertAction('enrollment/wards',{institutionId:s.institutionId},family,false);
    if(family)assert.deepEqual(linked.wards.map((r:{studentId:string})=>r.studentId),[studentId]);
    const manageIntake=!family&&has('admissions.manage'),approveIntake=!family&&has('admissions.approve');
    const intake=role!=='STUDENT'&&(manageIntake||approveIntake||has('admissions.view'));
    for(const key of protectedPaths.filter(k=>k.startsWith('POST /v1/enrollment/'))){
      const op=key.split('/').pop()!;
      if(op==='wards')continue;
      if(op==='transfer'){
        const allowed=has('students.promote')&&['SUPER_ADMIN','CAMPUS_ADMIN'].includes(role)&&has('students.transfer');
        await assertAction('enrollment/transfer',{...s,mode:'lifecycle',operation:'list'},allowed);
        continue;
      }
      const lookup=['schools','options','list'].includes(op);
      const life=['history','move','exit','issue','roster','previewYear','commitYear','yearHistory'].includes(op)||op.startsWith('document');
      if(op==='history')resetFixtureBuckets();
      const promote=!family&&has('students.promote'),issue=!family&&has('certificates.manage');
      const allowed=life?(op==='history'?promote||issue:op==='issue'||op.startsWith('document')?issue:promote):
        intake&&(lookup||(['approve','reject','exempt','offer'].includes(op)?approveIntake:
          op==='merit'?manageIntake||approveIntake:op==='details'?manageIntake||approveIntake||role==='PARENT':
          manageIntake||role==='PARENT'&&['enquire','apply'].includes(op)));
      const body={...s,mode:life?'lifecycle':'admissions',id:sample,version:1};
      if(!allowed||lookup||op==='history')await assertAction('enrollment/'+op,body,allowed,!['schools','options'].includes(op));
      if(op==='history'&&allowed){
        for(const id of [otherCampus,otherSchool])await request('enrollment/history',token,{...body,id},403);
      }
    }
    resetFixtureBuckets();
    const section=localClass.sectionId;
    const admit=(op:string,data:object={})=>assertAction('enrollment/'+op,{...s,mode:'admissions',section,...data},true);
    const lifecycle=(op:string,data:object={})=>assertAction('enrollment/'+op,{...s,mode:'lifecycle',...data},true);
    if(!family&&has('certificates.manage')){
      await lifecycle('documentSettings');
      await lifecycle('documentRoster',{section,page:1});
      const {documents}=await lifecycle('documentBatch',{section,kind:'Bonafide',ids:[sample]});
      assert.equal(documents.length,1);
      const revision=(await db.query('SELECT updated_at::text AS revision FROM students WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
        [s.institutionId,s.campusId,sample])).rows[0].revision;
      const {reference}=await lifecycle('issue',{id:sample,kind:'Study',revision});
      await lifecycle('documentRead',{reference});
      await lifecycle('documentRevoke',{reference,reason:'Issued in error'});
      assert.equal((await lifecycle('documentVerify',{reference})).document.state,'Revoked');
      await request('enrollment/documentRead',token,{...s,mode:'lifecycle',reference},409);
    }
    if(!family&&has('students.promote')){
      await lifecycle('yearHistory');
      const roster=await lifecycle('roster',{source:section});
      assert(roster.students.some((r:{id:string})=>r.id===sample));
      assert(!roster.students.some((r:{id:string})=>[otherSchool,otherCampus].includes(r.id)));
    }
    if(manageIntake||role==='PARENT'&&intake){
      const enquiry={first:'Matrix',last:'Applicant',parent:'Test Father',relation:'Father',mobile};
      const form={dob:'2018-04-10',gender:'OTHER',previous:'Example Primary',declared:true};
      const {id}=await admit('enquire',enquiry);
      await admit('apply',{id,version:1,...form});
      assert.equal((await admit('details',{id,version:2})).form.dob,form.dob);
      if(role==='PARENT'){
        const other=(await db.query('SELECT id,version FROM admission_requests WHERE institution_id=$1 AND campus_id=$2 AND created_by<>$3 LIMIT 1',
          [s.institutionId,s.campusId,ctx.accountId])).rows[0];
        assert(other);
        for(const op of ['details','apply'])await request('enrollment/'+op,token,{...s,mode:'admissions',...other,...form},403);
      }else{
        await admit('capacity',{seats:100});
        await admit('portal');
        await admit('publish',{amount:0,plan:null,open:true});
        assert.equal((await admit('portal')).current.enabled,true);
        await admit('merit',{page:1});
        resetFixtureBuckets();
        await admit('crmSettings',{join:false});
        await admit('crm');
        const rec={id,version:2};
        await admit('crmHistory',rec);
        assert.equal((await admit('crmCall',rec)).mobile,mobile);
        await admit('proofs',rec);
        await admit('schedule',{...rec,kind:'Written',at:new Date(Date.now()-60000).toISOString(),maximum:50,pass:25,venue:'Hall A'});
        await admit('score',{id,version:3,marks:35});
        assert.equal((await admit('reserve',{id,version:4})).status,'Reserved');
        await admit('verify',{id,version:5,birth:'Verified',school:'Verified',guardian:'Verified',confirmed:true,mobile});
        const second=await admit('enquire',{...enquiry,last:'Followup'});
        await admit('followUp',{id:second.id,version:1,advisor:null,callback:null,outcome:'Completed'});
        const version=(await db.query('SELECT version FROM admission_requests WHERE id=$1',[second.id])).rows[0].version;
        await admit('cancel',{id:second.id,version});
        if(approveIntake){
          resetFixtureBuckets();
          const portal=(await admit('portal')).current.id;
          await db.query(`INSERT INTO admission_intakes(request_id,institution_id,campus_id,portal_id,digest,amount)
            VALUES($1::uuid,$2,$3,$4,encode(digest($1::uuid::text,'sha256'),'hex'),0)`,[id,s.institutionId,s.campusId,portal]);
          await admit('offer',{id,version:6,days:7});
          const approval={id,version:7,roll:'AD'+profiles.length,plan:'Standard'};
          await request('enrollment/approve',token,{...s,mode:'admissions',...approval},409);
          assert.equal((await db.query(`UPDATE admission_intakes SET accepted=now()
            WHERE request_id=$1 AND institution_id=$2 AND campus_id=$3 AND expires>now()`,[id,s.institutionId,s.campusId])).rowCount,1);
          const admitted=await admit('approve',approval);
          assert.equal(admitted.status,'Admitted');
          const pupil=(await db.query('SELECT id,updated_at::text AS revision FROM students WHERE institution_id=$1 AND campus_id=$2 AND admission_number=$3',
            [s.institutionId,s.campusId,admitted.admission])).rows[0];
          assert(pupil);
          if(has('students.promote')){
            resetFixtureBuckets();
            const destination=(await db.query(`INSERT INTO campus_course_sections(campus_id,course_id,section_name,campus_course_offering_id)
              SELECT campus_id,course_id,$2,campus_course_offering_id FROM campus_course_sections WHERE id=$1 RETURNING id`,
              [section,'Transfer '+profiles.length])).rows[0].id;
            await lifecycle('move',{...pupil,section:destination,destination:s.campusId,kind:'Transferred',roll:approval.roll,reason:'Section change'});
            const revision=(await db.query('SELECT updated_at::text AS revision FROM students WHERE id=$1 AND institution_id=$2',
              [pupil.id,s.institutionId])).rows[0].revision;
            await lifecycle('exit',{id:pupil.id,revision,kind:'Withdrawn',reason:'Fixture withdrawal',cleared:true});
            assert((await lifecycle('history',{id:pupil.id})).history.some((e:{kind:string})=>e.kind==='Withdrawn'));
            const graduate=randomUUID();
            await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name,admission_number)
              VALUES($1,$2,$3,$4,'Graduate','Graduate Test',$4)`,[graduate,s.institutionId,s.campusId,graduate.slice(0,10)]);
            await db.query(`INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,campus_course_section_id)
              VALUES($1,$2,$3,$4,$5,$6)`,[graduate,s.institutionId,s.campusId,yearId,courseId,destination]);
            const source=await lifecycle('roster',{source:destination});
            const decisions=[{id:graduate,revision:source.students[0].revision,kind:'Alumni',cleared:true}];
            const {batch}=await lifecycle('previewYear',{source:destination,year:null,reason:'Graduation',decisions});
            const confirm={batch,confirmed:true};
            await request('enrollment/commitYear',boardOwner,{...s,mode:'lifecycle',...confirm},409);
            assert.equal((await lifecycle('commitYear',confirm)).completed,1);
            resetFixtureBuckets();
          }
          const third=await admit('enquire',{...enquiry,last:'Transfer'});
          await admit('apply',{...form,id:third.id,version:1});
          await admit('exempt',{id:third.id,version:2,reason:'Transfer policy'});
          await admit('reject',{id:third.id,version:3,reason:'Eligibility'});
        }
      }
    }
    resetFixtureBuckets();
    const feePlan=!family&&has('fees.plan.manage'),credit=!family&&has('fees.credit.manage');
    const feeRead=has('fees.view')||!family&&['manage','plan.manage','collect','credit.manage','discount.request',
      'discount.review','cancel','refund.approve','refund','reconcile','report.view'].some(code=>has('fees.'+code));
    const payer=role==='PARENT'&&has('fees.pay'),specialManager=feePlan&&has('circular.manage');
    const specialParent=role==='PARENT'&&has('circular.view')&&has('fees.view');
    const feeActions:Record<string,boolean>={
      schools:true,options:true,wards:true,list:true,receipts:true,gatewayRefund:false,students:feePlan||credit,plan:feePlan,issue:feePlan,
      collect:!family&&has('fees.collect'),request:role!=='STUDENT'&&has('fees.discount.request'),
      review:!family&&has('fees.discount.review'),refund:!family&&has('fees.refund'),reconcile:!family&&has('fees.reconcile'),
      checkout:payer,check:payer||!family&&has('fees.reconcile'),report:!family&&has('fees.report.view'),
      export:!family&&has('fees.report.view')&&has('fees.report.export'),bulkOptions:feePlan,bulkPreview:feePlan,bulkIssue:feePlan,
      family:payer,familyCheckout:payer,advance:credit,credit:family||credit,applyCredit:credit,cancel:!family&&has('fees.cancel'),
      refundReview:!family&&has('fees.refund.approve'),special:specialManager||specialParent,publishSpecial:specialManager,
      participants:specialManager,consent:specialParent,decline:specialParent,registrationStatus:specialParent
    };
    for(const [op,grant] of Object.entries(feeActions)){
      const allowed=feeRead&&grant;
      const lookup=['schools','options','wards'].includes(op);
      if(allowed&&!lookup&&!['list','students','bulkOptions','family'].includes(op))continue;
      const out=await assertAction('fees/'+op,scopedBody,allowed,!lookup);
      if(allowed&&family&&op==='wards')assert.deepEqual(out.wards.map((w:{studentId:string})=>w.studentId),[studentId]);
      if(allowed&&family&&op==='list')for(const id of [sample,otherSchool,otherCampus])
        await request('fees/list',token,{...scopedBody,studentId:id},403);
    }
    if(!allCampuses||!has('fees.accounts.manage'))await assertAction('fees/accounts/register',s,false);
    else{
      resetFixtureBuckets();
      const account=(op:string,data:object={})=>assertAction('fees/accounts/'+op,{...s,...data},true);
      const owner=(op:string,data:object)=>request('fees/accounts/'+op,boardOwner,{...s,...data});
      const credentials=(name:string)=>({name,key:'rzp_test_'+randomUUID().replaceAll('-',''),secret:randomUUID(),webhook:randomUUID(),allowLive:false});
      const keys=credentials('test_'+role.toLowerCase());
      const registered=await account('register',keys);
      const list=await account('list');
      assert(!JSON.stringify(list).includes(keys.secret));
      assert(list.pending.some((x:{id:string;reviewable:boolean})=>x.id===registered.id&&!x.reviewable));
      await owner('decline',{id:registered.id});
      const active=await owner('register',credentials('active_'+role.toLowerCase()));
      await account('activate',{id:active.id});
      await account('retire',{id:active.id});
      const pending=await owner('register',credentials('decline_'+role.toLowerCase()));
      await account('decline',{id:pending.id});
      const rule={institution:false,category:'Matrix '+role,merchant:'legacy'};
      const mine=await account('propose',rule);
      await request('fees/accounts/approve',token,{...s,id:mine.id},403);
      await owner('reject',{id:mine.id});
      for(const op of ['reject','approve']){
        const draft=await owner('propose',rule);
        await account(op,{id:draft.id});
      }
      resetFixtureBuckets();
    }
    await assertAction('fees/finance/sync',{...s,day:'2025-01-01',merchant:'matrix'},false,false);
    if(allCampuses&&has('fees.finance.view')&&has('fees.finance.close')){
      const day='2025-02-'+String(profiles.length+1).padStart(2,'0'),utr='BANKREF'+profiles.length;
      const finance=(op:string,data:object={})=>decision('POST','/v1/fees/finance/'+op,true,{institutionId:s.institutionId,day,...data});
      await decision('POST','/v1/fees/finance/bank',false,{institutionId:s.institutionId,day,merchant:'legacy',rows:[{day,utr,amount:500}]});
      await db.query('INSERT INTO fee_bank_entries(institution_id,merchant,utr,day,amount,imported_by) VALUES($1,\'legacy\',$2,$3,500,$4)',
        [s.institutionId,utr,day,profileId]);
      const dashboard=await finance('dashboard');
      assert.equal(dashboard.open,1);
      await finance('note',{issue:dashboard.items[0].key,state:'Accepted',note:'Verified synthetic credit'});
      const close={version:(await finance('dashboard')).version,cash:0,note:'Checked'};
      await finance('close',close);
      await request('fees/finance/close',token,{institutionId:s.institutionId,day,...close},409);
    }
    if(feeRead){
      const fee=(op:string,data:object)=>assertAction('fees/'+op,{...scopedBody,...data},true);
      const trip={title:'Museum '+role,category:'Trip',description:'Visit the museum',amount:500,
        capacity:100,sections:[section],deadline:'2027-03-30',event:'2027-03-31'};
      if(specialManager){
        const {id}=await fee('publishSpecial',trip);
        await fee('special',{collection:id});
        await fee('participants',{collection:id});
        resetFixtureBuckets();
      }
      if(!feePlan||feeActions.review){
        if(family)await db.query(`INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,campus_course_section_id)
          VALUES($1,$2,$3,$4,$5,$6)`,[studentId,s.institutionId,s.campusId,yearId,courseId,section]);
        const ownerFee=(op:string,data:object)=>request('fees/'+op,boardOwner,{...s,yearId,...data});
        const plan=await ownerFee('plan',{name:'Review '+role,due:'2027-01-01',components:[{name:'Activity',amount:2000}]});
        const invoice=(await ownerFee('issue',{plan:plan.id,student:studentId||sample})).id;
        const bill=await fee('receipts',{invoice});
        assert.equal(bill.item.student,studentId||sample);
        if(feeActions.refundReview){
          const receipt=await ownerFee('collect',{invoice,balance:2000,amount:200,method:'Cash',reference:'REFCHECK-'+role});
          const maker=(await request('auth/me/bootstrap',boardOwner)).activeProfile.profileId;
          const job=(await db.query(`INSERT INTO fee_refund_jobs(institution_id,campus_id,invoice_id,requested_by,receipt_id,amount,reason)
            VALUES($1,$2,$3,$4,$5,100,'Fixture review') RETURNING id`,[s.institutionId,s.campusId,invoice,maker,receipt.id])).rows[0].id;
          const review={invoice,job,approve:false};
          await request('fees/refundReview',boardOwner,{...s,yearId,...review},409);
          await fee('refundReview',review);
        }
        if(!feePlan&&feeActions.collect)
          await fee('collect',{invoice,balance:2000,amount:100,method:'Cash',reference:'CASH-'+role});
        const concession={invoice,amount:100,note:'Fixture concession'};
        if(feeActions.review){
          const made=await ownerFee('request',concession);
          const review={invoice,request:made.id,decision:'Rejected',note:'Not eligible'};
          await request('fees/review',boardOwner,{...s,yearId,...review},409);
          await fee('review',review);
        }
        if(!feePlan&&feeActions.request)await fee('request',concession);
        if(payer){
          resetFixtureBuckets();
          if(specialParent){
            for(const op of ['decline','consent']){
              const {id:collection}=await ownerFee('publishSpecial',{...trip,title:trip.title+' '+op});
              await fee('special',{collection});
              await fee(op,{collection,consent:true,amount:500,mode:'test'});
              await fee('registrationStatus',{collection});
            }
          }
          const issue=async(name:string)=>{
            const plan=await ownerFee('plan',{name,due:'2027-01-01',components:[{name:'Materials',amount:500}]});
            return (await ownerFee('issue',{plan:plan.id,student:studentId})).id;
          };
          const single=await issue('Parent checkout');
          await fee('checkout',{invoice:single,mode:'test',amount:200,balance:500});
          await fee('check',{invoice:single});
          const items=[];
          for(const name of ['Books','Supplies'])items.push({invoice:await issue(name),amount:500,balance:500});
          await fee('familyCheckout',{mode:'test',items});
        }
        if(family)await db.query('DELETE FROM student_academic_details WHERE student_id=$1 AND institution_id=$2 AND campus_id=$3',
          [studentId,s.institutionId,s.campusId]);
      }
      if(credit||family)await fee('credit',{student:sample});
      if(credit)await fee('advance',{student:sample,method:'Cash',reference:'ADV-'+role,amount:500,note:'Fixture deposit'});
      if(role==='CAMPUS_ADMIN'&&!feePlan){
        // The school creates the fee structure; the campus processes its own invoices.
        const invoiceFor=async(name:string)=>{
          const owner=(op:string,data:object)=>request('fees/'+op,boardOwner,{...s,yearId,...data});
          const plan=await owner('plan',{name,due:'2027-01-01',components:[{name:'Books',amount:1000}]});
          return (await owner('issue',{plan:plan.id,student:sample})).id;
        };
        const invoice=await invoiceFor('Campus payments'),reference='CAMPUS-PAY';
        await fee('check',{invoice});
        const receipt=(await fee('collect',{invoice,balance:1000,amount:200,method:'Cash',reference})).id;
        await fee('reconcile',{invoice,reference,amount:200,receipt,note:'Cash received'});
        await fee('refund',{invoice,reference:'CAMPUS-RETURN',amount:100,receipt,note:'Partial refund'});
        const bill=await invoiceFor('Campus credit');
        const available=(await fee('credit',{student:sample})).balance;
        await fee('applyCredit',{invoice:bill,amount:100,balance:1000,credit:available,note:'Apply deposit'});
        await fee('cancel',{invoice:bill,balance:900,paid:100,note:'Cancelled fixture'});
      }
      if(feePlan){
        const plan=await fee('plan',{name:'Plan '+role,due:'2027-01-01',components:[{name:'Teaching',amount:2000}]});
        for(const id of [otherCampus,otherSchool])await request('fees/issue',token,{...scopedBody,student:id,plan:plan.id},403);
        const invoice=(await fee('issue',{plan:plan.id,student:sample})).id;
        await fee('receipts',{invoice});
        if(has('fees.reconcile'))await fee('check',{invoice});
        if(has('fees.collect')){
          const reference='PAY-'+role;
          const receipt=(await fee('collect',{invoice,balance:2000,amount:200,method:'Cash',reference})).id;
          if(has('fees.reconcile'))await fee('reconcile',{invoice,reference,amount:200,receipt,note:'Cash received'});
          if(has('fees.refund'))await fee('refund',{invoice,reference:'RETURN-'+role,amount:100,receipt,note:'Partial refund'});
        }
        if(has('fees.discount.request'))await fee('request',{invoice,amount:100,note:'Fixture request'});
        const bulkPlan=await fee('plan',{name:'Bulk '+role,due:'2027-02-01',components:[{name:'Library',amount:1000}]});
        const selection={plan:bulkPlan.id,sections:[section],entireCampus:false};
        const {preview}=await fee('bulkPreview',selection);
        assert.equal((await fee('bulkIssue',{...selection,version:preview.version})).issued,preview.invoices);
        const bill=(await db.query('SELECT id FROM fee_invoices WHERE institution_id=$1 AND campus_id=$2 AND plan_id=$3 AND student_id=$4',
          [s.institutionId,s.campusId,bulkPlan.id,sample])).rows[0].id;
        if(credit){
          const available=(await fee('credit',{student:sample})).balance;
          await fee('applyCredit',{invoice:bill,amount:100,balance:1000,credit:available,note:'Apply deposit'});
        }
        if(has('fees.cancel'))await fee('cancel',{invoice:bill,balance:credit?900:1000,paid:credit?100:0,note:'Cancelled fixture'});
      }
      if(has('fees.report.view')){
        await fee('report',{kind:'Collections'});
        if(has('fees.report.export'))assert((await fee('export',{kind:'Collections'})).file.length>0);
      }
      if(family){
        const otherBill=(await db.query('SELECT id FROM fee_invoices WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 LIMIT 1',
          [s.institutionId,s.campusId,sample])).rows[0].id;
        for(const op of ['receipts','check','checkout','request']){
          await request('fees/'+op,token,{...scopedBody,invoice:otherBill,amount:100,note:'Other student'},403);
        }
      }
    }
    const salaryScope={...s,mode:'salary',date:'2025-01-01'};
    const canDefault=has('payroll.settings.manage')&&(company||['SUPER_ADMIN','HR_ADMIN'].includes(role));
    const salaryVersion=canDefault?(await request('payroll/load',token,salaryScope)).defaults.version:null;
    await assertAction('payroll/defaults',{...salaryScope,defaults:{version:salaryVersion,mode:'MANUAL_COMPONENTS',da:0,ta:0,hra:0,pf:0}},canDefault);
    for(const op of ['schools','options','load','mark','save','prepare','publish','cancel']){
      const mode=op==='save'?'salary':['prepare','publish','cancel'].includes(op)?'run':'attendance';
      const allowed=!family&&(mode==='salary'?has('payroll.settings.manage'):mode==='run'?
        has('payroll.process')||has('payroll.publish'):has('staff.attendance.manage'));
      if(!allowed||['schools','options','load'].includes(op))
        await assertAction('payroll/'+op,{...s,mode,date:'2025-01-01'},allowed,!['schools','options'].includes(op));
    }
    if(internal&&(has('staff.attendance.manage')||has('payroll.settings.manage')||has('payroll.process')||has('payroll.publish'))){
      const date=new Date(Date.UTC(2023,profiles.length,1)).toISOString().slice(0,10);
      const staffId=randomUUID();
      await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
        VALUES($1,$2,$3,'Payroll','Payroll Test',$4)`,[staffId,s.institutionId,s.campusId,staffId.slice(0,10)]);
      await db.query(`INSERT INTO staff_employment(staff_id,joining_date,exit_date)
        VALUES($1,$2::date,$2::date+interval '1 month - 1 day')`,[staffId,date]);
      const paid={...s,date,mode:'run'};
      const terms={basic:2500000,allowances:1000,pf:200,tax:300,other:0};
      const pay=(op:string,details:object,authorized:boolean)=>authorized?
        assertAction('payroll/'+op,{...paid,...details},true):request('payroll/'+op,boardOwner,{...paid,...details});
      await pay('save',{mode:'salary',id:staffId,revision:null,terms},has('payroll.settings.manage'));
      await pay('mark',{mode:'attendance',changes:[{id:staffId,version:0,status:'Present'}]},has('staff.attendance.manage'));
      await db.query(`INSERT INTO employee_register(institution_id,campus_id,work_date,staff_id,status,marked_by)
        SELECT $1,$2,d,$3,'Present',$4 FROM generate_series($5::date+1,$5::date+interval '1 month - 1 day',interval '1 day') d`,
        [s.institutionId,s.campusId,staffId,profileId,date]);
      if(has('payroll.process')||has('payroll.publish')){
        const preview=await request('payroll/load',boardOwner,paid);
        assert(preview.ready);
        if(!has('payroll.process'))await assertAction('payroll/prepare',{...paid,version:preview.version},false);
        const {id}=await pay('prepare',{version:preview.version},has('payroll.process'));
        if(has('payroll.process'))await request('payroll/publish',token,{...paid,id},403);
        await pay('cancel',{id},true);
        const second=await request('payroll/prepare',boardOwner,{...paid,version:preview.version});
        await assertAction('payroll/publish',{...paid,id:second.id},has('payroll.publish'));
      }
    }
    const crew=['DRIVER','ATTENDANT'].includes(role);
    const transportManager=!crew&&!family&&has('transport.manage');
    const transportView=transportManager||has('transport.view');
    await request('transport/live',token,{...s,studentId},transportView?204:403);
    decisions.set('POST /v1/transport/live',transportView?204:403);
    if(transportView){
      await action('transport/list',true,{studentId});
      if(family){
        await action('transport/journeys',true,{studentId,page:1});
        for(const op of ['journeys','list','live'])await request('transport/'+op,token,{...s,studentId:sample,page:1},403);
      }
    }
    if(transportManager||crew&&has('transport.operate')&&transportView){
      const dispatch=async(op:string,body:object={})=>transportManager?action('transport/'+op,true,body):
        request('transport/'+op,boardOwner,{...s,...body});
      const expiry='2099-06-01',stop='Main';
      const vehicle=(await dispatch('vehicle',{registration:'TEST-'+role,active:true,seats:12,
        documents:{insurance:expiry,fitness:expiry,pollution:expiry,permit:expiry,registration:expiry}})).id;
      const route=(await dispatch('route',{vehicle,name:'Route '+role,driver:role==='DRIVER'?profileId:busDriver,
        attendant:role==='ATTENDANT'?profileId:undefined,licence:expiry,stops:[{name:stop,pickup:'07:00',drop:'15:30'}]})).id;
      await dispatch('students',{q:'Matrix'});
      await dispatch('assign',{route,student:sample,stop,direction:'Both'});
      const ride=(op:string,details:object={})=>action('transport/'+op,true,{route,...details});
      const roster=await ride('roster');
      if(transportManager)assert.deepEqual(roster.rows.map((row:{id:string})=>row.id),[sample]);
      const trip=(await ride('start',{direction:'Pickup'})).id;
      if(crew){
        await ride('sharing',{trip});
        const fix={trip,lat:0,lng:0,accuracy:10};
        await request('transport/position',token,{...s,...fix,route,profileId:randomUUID()},403);
        await ride('position',fix);
      }
      await ride('delay',{trip,minutes:2});
      await ride('arrive',{trip,stop});
      await request('transport/mark',token,{...s,route,trip,student:otherCampus,mark:'Absent'},403);
      await ride('mark',{trip,student:sample,mark:'Absent'});
      await ride('finish',{trip});
      if(crew)await request('transport/sharing',token,{...s,route,trip},403);
      await dispatch('log',{trip});
      await dispatch('history',{page:1});
      await dispatch('remove',{route,student:sample});
      await dispatch('retire',{route});
    }
    if(has('alumni.view')&&role!=='PARENT'&&role!=='ALUMNI_USER'){
      const student=role==='STUDENT',manage=!student&&has('alumni.manage');
      const career=(op:string,grant:boolean,details:object={})=>action('alumni/'+op,grant,details);
      await career('list',true);
      for(const op of ['register','visibility'])await career(op,false,{listed:false,mentor:false});
      await career('milestone',student,{day:today,kind:'Education',title:'Study',organization:'School',notes:'Matrix'});
      const post=await career('publish',manage,{kind:'Internship',title:'Careers '+role,organization:'School',
        deadline:'2099-01-01',description:'Guidance'});
      const id=post.id||randomUUID();
      if(manage){
        const graduate=await fixtureProfile(s,'USER',String(9171100000+profiles.length));
        const member=(await db.query(`INSERT INTO career_members(institution_id,campus_id,student,account,batch,profession,listed,mentor)
          VALUES($1,$2,$3,$4,2024,'Teacher',true,true) RETURNING id`,[s.institutionId,s.campusId,sample,graduate.accountId])).rows[0].id;
        await career('verify',true,{id:member,state:'Approved'});
        const exchange=await db.query(`INSERT INTO career_exchanges(institution_id,campus_id,sender,student,recipient,kind,state)
          VALUES($1,$2,$3,$4,$5,'Mentorship','Review') RETURNING id`,[s.institutionId,s.campusId,responder.accountId,sample,member]);
        await career('respond',true,{id:exchange.rows[0].id,state:'Invited'});
        const app=await db.query(`INSERT INTO career_applications(institution_id,campus_id,post,account,student,statement)
          VALUES($1,$2,$3,$4,$5,pgp_sym_encrypt('Fixture',$6)) RETURNING id`,[s.institutionId,s.campusId,id,
          responder.accountId,sample,process.env.STUDENT_PII_SECRET]);
        await career('advance',true,{id:app.rows[0].id,from:'Applied',to:'Shortlisted'});
        await db.query('DELETE FROM career_members WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[s.institutionId,s.campusId,member]);
      }
      if(student){
        const opportunity=await request('alumni/publish',boardOwner,{...s,kind:'Internship',title:'Library',organization:'School',
          deadline:'2099-01-01',description:'Library internship'});
        const applied=await career('apply',true,{id:opportunity.id,statement:'I enjoy reading'});
        await career('advance',false,{id:applied.id,from:'Applied',to:'Shortlisted'});
        await career('advance',true,{id:applied.id,from:'Applied',to:'Withdrawn'});
        const mentor=await db.query(`INSERT INTO career_members(institution_id,campus_id,student,account,batch,profession,listed,mentor,state)
          VALUES($1,$2,$3,$4,2024,'Teacher',true,true,'Approved') RETURNING id`,[s.institutionId,s.campusId,sample,responder.accountId]);
        const asked=await career('request',true,{id:mentor.rows[0].id,kind:'Mentorship',question:'What should I study?'});
        await career('respond',false,{id:asked.id,state:'Invited'});
        await db.query('DELETE FROM career_members WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[s.institutionId,s.campusId,mentor.rows[0].id]);
      }
      await career('close',manage,{id});
      if(!student)for(const op of ['request','apply'])await career(op,false,{id});
      if(!manage)await career('verify',false,{id,state:'Approved'});
      if(!student&&!manage)await career('advance',false,{id});
    }
    const leader=allCampuses||['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role);
    const directory=has('students.view')||has('students.manage');
    const masters=['masters.view','masters.manage','access_control.manage'].some(has);
    for(const op of ['roles','roles/options','catalog?type=boards'])await decision('GET','/v1/masters/'+op,masters);
    await decision('POST','/v1/masters/catalog/upsert',company&&(has('masters.manage')||has('access_control.manage')),
      {type:'boards',id:boardId,code:'MATRIX_TEST',name:'Matrix test'});
    if(!company)await decision('POST','/v1/masters/catalog/upsert',false,{type:'qualifications',name:'Matrix test'});
    for(const level of ['software','institution','boards','effective']){
      const path='/v1/students/field-policy/'+level;
      const grant=level==='effective'?directory:has('students.manage')&&(level!=='software'||company);
      await decision('GET',path,grant);
      if(level!=='effective')await decision('PUT',path,grant&&(company||role==='SUPER_ADMIN'),{institutionId:s.institutionId,boardId,rules:[{fieldKey:'firstName'}]});
    }
    const designer='/v1/students/field-policy/designer',canDesign=(company||role==='SUPER_ADMIN')&&has('students.manage');
    const canRead=canDesign||directory&&['CAMPUS_ADMIN','PRINCIPAL','CHAIRMAN_FOUNDER','CHAIRMAN'].includes(role);
    const currentDesign=await decision('GET',designer+'?institutionId='+s.institutionId,canRead);
    if(canRead&&!canDesign){assert.equal(currentDesign.access,'review');assert.equal(currentDesign.draft,null);}
    const designBody={institutionId:s.institutionId,fields:[],action:'draft',revision:currentDesign.revision||0};
    await decision('POST',designer,canDesign,designBody);
    if(canDesign){
      if(!company)await request(designer,token,{...designBody,institutionId:foreign.institutionId},403);
      await request(designer,token,designBody,409);
      await request(designer,token,{...designBody,action:'preview',campusId:foreign.campusId},403);
    }
    const editStudent=!family&&role!=='TEACHER'&&has('students.manage');
    if(directory){
      const effective='students/field-policy/effective?institutionId='+s.institutionId+'&campusId=';
      await request(effective+foreign.campusId,token,undefined,403);
      const policy=await request(effective+s.campusId,token);
      assert.equal(policy.campusId,s.campusId);
      assert(policy.template.code);
      assert(policy.rules.some((r:any)=>r.fieldKey==='governmentIds.pen'&&!r.required));
    }
    const options=await request('students/lookups',token,undefined,directory?200:403);
    const register=await request('students/list?pageSize=100',token,undefined,directory?200:403);
    if(directory){
      const ids=register.rows.map((r:{studentId:string})=>r.studentId);
      assert(!ids.includes(otherSchool));
      assert.equal(ids.includes(otherCampus),allCampuses,role);
      assert.equal(ids.includes(sample),!family&&role!=='TEACHER',role);
      if(family)assert.deepEqual(ids,[studentId]);
      if(!allCampuses)assert(options.campuses.every((c:{id:string})=>c.id===s.campusId));
    }
    decisions.set('GET /v1/students/lookups',directory?200:403);
    decisions.set('GET /v1/students/list',directory?200:403);
    const sensitive=directory&&allCampuses;
    await request('students/sensitive?studentId='+sample+'&reason=FixtureReview',token,undefined,sensitive?200:403);
    decisions.set('GET /v1/students/sensitive',sensitive?200:403);
    for(const id of [sample,otherSchool,...allCampuses?[]:[otherCampus]]){
      const body={...s,studentId:id};
      const expected=!editStudent?403:id===sample?200:404;
      if(id!==sample||!editStudent)
        await request('students/upsert',token,{payload:{...body,identity:{firstName:'Changed'}}},expected);
      for(const action of ['archive','restore']){
        await request('students/'+action,token,body,expected,'PATCH');
        if(id===sample)decisions.set('PATCH /v1/students/'+action,expected);
      }
    }
    if(!editStudent)decisions.set('POST /v1/students/upsert',403);
    else{
      const upsert=(name:string,id?:string)=>decision('POST','/v1/students/upsert',true,
        {payload:{...s,studentId:id,identity:{firstName:name,lastName:'Fixture'}}});
      const created=await upsert('New');
      assert.equal((await upsert('Updated',created.studentId)).studentId,created.studentId);
      const saved=await db.query('SELECT first_name FROM students WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
        [s.institutionId,s.campusId,created.studentId]);
      assert.deepEqual(saved.rows,[{first_name:'Updated'}]);
      const update={...s,studentId:created.studentId,identity:{firstName:'Updated'},academic:{academicYearId:yearId,courseId,sectionId:section}};
      await request('students/upsert',token,{payload:update});
      await request('students/upsert',token,{payload:{...update,academic:{...update.academic,sectionId:otherClass.sectionId}}},403);
      await upsert('Preserved',created.studentId);
      const placement=await db.query(`SELECT campus_course_section_id FROM student_academic_details
        WHERE student_id=$1 AND institution_id=$2 AND campus_id=$3 AND is_current AND is_active`,[created.studentId,s.institutionId,s.campusId]);
      assert.deepEqual(placement.rows,[{campus_course_section_id:section}]);
      await request('students/archive',token,{...s,studentId:created.studentId},200,'PATCH');
    }
    const hr=has('hr.view')||has('hr.manage'),hrManage=has('hr.manage');
    const staffBase='/v1/hr-staff/';
    await decision('GET',staffBase+'capability-status?featureCode=STAFF_MANAGEMENT',true);
    await decision('GET',staffBase+'leave/requests',hr);
    await decision('GET',staffBase+'tasks',true);
    const personalTask=internal&&role!=='ALUMNI_USER';
    const task={institutionId:s.institutionId,taskType:'MY_PROFILE_COMPLETION',action:'DONE',accountId:responder.accountId};
    await decision('POST',staffBase+'tasks/state',personalTask,task);
    const state=await db.query(`SELECT account_id FROM user_task_states WHERE institution_id=$1 AND task_type=$2 AND is_done`,
      [s.institutionId,task.taskType]);
    assert.deepEqual(state.rows.map(r=>r.account_id),personalTask?[ctx.accountId]:[]);
    if(personalTask)await request(staffBase+'tasks/state',token,{...task,action:'RESET'});
    await request(staffBase+'tasks/state',token,{...task,taskType:'MY_UNRECOGNIZED'},403);
    await decision('POST',staffBase+'validation-rules/upsert',false,{requireDob:true});
    if(!hrManage)await decision('POST',staffBase+'staff/workflow/request/review',false,
      {requestId:randomUUID(),requestType:'QUALIFICATION',decision:'APPROVE'});
    if(hrManage)for(const kind of ['qualification','experience']){
      const path=staffBase+'staff/workflow/request/review';
      for(const [id,maker] of [[employee,ctx.accountId],[foreignEmployee,responder.accountId],
        [outsideEmployee,responder.accountId],[employee,responder.accountId]]){
        const requestId=randomUUID();
        const table='staff_'+kind+'_change_requests';
        await db.query('INSERT INTO '+table+"(id,staff_id,action_type,requested_by_account_id) VALUES($1,$2,'UPSERT',$3)",
          [requestId,id,maker]);
        const review={requestId,requestType:kind.toUpperCase(),decision:'REJECT',reviewNotes:'Fixture review'};
        const authorized=maker!==ctx.accountId&&(id===employee||id===outsideEmployee&&allCampuses);
        if(authorized)await decision('POST',path,true,review);
        await request(path,token,review,404);
        const row=await db.query('SELECT status,reviewed_by_account_id FROM '+table+' WHERE id=$1',[requestId]);
        assert.deepEqual(row.rows,[{status:authorized?'REJECTED':'PENDING',reviewed_by_account_id:authorized?ctx.accountId:null}]);
        await db.query('DELETE FROM '+table+' WHERE id=$1',[requestId]);
      }
    }
    await decision('GET',staffBase+'leave/policies',hr);
    await decision('GET',staffBase+'validation-rules',hr);
    await decision('GET',staffBase+'staff/workflow/requests',hrManage);
    await decision('POST',staffBase+'leave/policies/upsert',hrManage,{leaveType:'MATRIX',annualQuotaDays:10});
    for(const kind of ['qualification','experience','attendance','leave']){
      const path=staffBase+'staff/workflow/'+kind;
      const body={staffId:employee,qualificationName:'Degree',employerName:'Matrix',leaveType:'MATRIX',balanceDays:2};
      await decision('POST',path+'/upsert',hrManage,body);
      if(hrManage)for(const id of [foreignEmployee,...allCampuses?[]:[outsideEmployee]])
        await request(path+'/upsert',token,{...body,staffId:id},404);
      if(kind==='qualification'||kind==='experience'){
        const table=kind==='qualification'?'staff_qualifications':'staff_experience_history';
        const id=hrManage?(await db.query('SELECT id FROM '+table+' WHERE staff_id=$1 AND is_active',[employee])).rows[0].id:randomUUID();
        await decision('PATCH',path+'/deactivate',hrManage,{...body,id});
        if(hrManage)await request(path+'/upsert',token,{...body,id},404);
      }
    }
    const staffList=await request('hr-staff/staff',token,undefined,hr?200:403);
    const staffLookups=await request('hr-staff/lookups',token,undefined,hr?200:403);
    if(hr){
      const ids=staffList.rows.map((r:{id:string})=>r.id);
      assert(ids.includes(employee)&&!ids.includes(foreignEmployee));
      assert.equal(ids.includes(outsideEmployee),allCampuses);
      assert.equal(ids.includes(unassigned),allCampuses);
      if(!allCampuses)assert(staffLookups.campuses.every((c:{id:string})=>c.id===s.campusId));
    }
    for(const op of ['staff','lookups'])decisions.set('GET /v1/hr-staff/'+op,hr?200:403);
    for(const staffId of [employee,foreignEmployee,...allCampuses?[]:[outsideEmployee,unassigned]]){
      const scope=staffId===employee?200:404;
      for(const op of ['sensitive','workflow']){
        const status=(op==='workflow'?hr:hrManage)?scope:403;
        await request('hr-staff/staff/'+op+'?staffId='+staffId+'&reason=FixtureReview',token,undefined,status);
        if(staffId===employee)decisions.set('GET /v1/hr-staff/staff/'+op,status);
      }
      for(const op of ['status','archive','restore']){
        const status=hrManage?scope:403;
        await request('hr-staff/staff/'+op,token,{institutionId:s.institutionId,staffId,isActive:false},status,'PATCH');
        if(staffId===employee)decisions.set('PATCH /v1/hr-staff/staff/'+op,status);
      }
    }
    const originalFetch=globalThis.fetch;
    let providerCalls=0;
    try{
      globalThis.fetch=async(input,init)=>{
        if(String(input)==='https://ifsc.razorpay.com/TEST0000001'){
          providerCalls++;
          return Response.json({BANK:'Fixture Bank'});
        }
        assert.equal(new URL(String(input)).origin,new URL(base).origin);
        return originalFetch(input,init);
      };
      await decision('GET',staffBase+'ifsc/details?ifsc=TEST0000001',hr);
      assert.equal(providerCalls,hr?1:0);
    }finally{globalThis.fetch=originalFetch;}
    const selfStaff=!['PARENT','STUDENT','VENDOR','ALUMNI_USER'].includes(role);
    const selfPath=staffBase+'self/';
    const identityFixtures=[randomUUID(),randomUUID()];
    for(const id of identityFixtures){
      await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
        VALUES($1,$2,$3,'Self','Self Fixture',$4)`,[id,s.institutionId,sibling,id.slice(0,10)]);
      await db.query('INSERT INTO staff_contacts(staff_id,mobile_primary) VALUES($1,$2)',[id,mobile]);
      if(!allCampuses)await request(selfPath+'profile',token,undefined,403);
    }
    await db.query('UPDATE staff SET primary_campus_id=$1 WHERE id=ANY($2::uuid[])',[s.campusId,identityFixtures]);
    await request(selfPath+'profile',token,undefined,403);
    await request(selfPath+'profile/upsert',token,{nationality:'Ambiguous'},403);
    await db.query('UPDATE staff SET is_active=false WHERE id=$1',[identityFixtures[1]]);
    await decision('GET',selfPath+'profile',selfStaff);
    await decision('POST',selfPath+'profile/upsert',selfStaff,{nationality:'Fixture'});
    await decision('GET',selfPath+'workflow',selfStaff&&hr);
    await decision('GET',selfPath+'leave-summary',selfStaff&&has('staff.leave.self'));
    const changedStaff=await db.query("SELECT id FROM staff WHERE id=ANY($1::uuid[]) AND nationality IN ('Fixture','Ambiguous')",[identityFixtures]);
    assert.deepEqual(changedStaff.rows.map(row=>row.id),selfStaff?[identityFixtures[0]]:[]);
    const updateEmployee={...s,staffId:identityFixtures[0],firstName:'Staff',mobileNumber:mobile,dateOfBirth:'1980-01-01',staffType:'NON_TEACHING'};
    if(hrManage)for(const id of [foreignEmployee,...allCampuses?[]:[outsideEmployee]])
      await request(staffBase+'staff/upsert',token,{...updateEmployee,staffId:id},404);
    await decision('POST',staffBase+'staff/upsert',hrManage,updateEmployee);
    const upload={mimeType:'image/png',dataBase64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='};
    for(const op of ['self/photo/upload','self/workflow/document/upload','staff/photo/upload']){
      const own=op.startsWith('self/');
      const staffId=identityFixtures[0];
      const canUpload=own?selfStaff:hrManage;
      const out=await decision('POST',staffBase+op,canUpload,{...upload,staffId:own?foreignEmployee:staffId});
      if(canUpload){
        const path=out.photoPath||out.documentPath;
        assert(path==='/uploads/staff-photos/'+staffId+'.png'||
          new RegExp('^/uploads/staff-documents/'+staffId+'-[0-9]+[.]png$').test(path));
        const saved=await db.query('SELECT digest FROM storage_links WHERE institution_id=$1 AND path=$2',[s.institutionId,path]);
        assert.equal(saved.rowCount,1);
      }
      if(!own&&hrManage)for(const id of [foreignEmployee,...allCampuses?[]:[outsideEmployee]])
        await request(staffBase+op,token,{...upload,staffId:id},404);
    }
    const personalLeave=selfStaff&&has('staff.leave.self');
    const absence={leaveType:'MATRIX',fromDate:'2027-02-15',toDate:'2027-02-15',totalDays:1};
    const applyPath=staffBase+'leave/requests/apply',reviewPath=staffBase+'leave/requests/review';
    for(const id of [foreignEmployee,...allCampuses?[]:[outsideEmployee]])
      await request(applyPath,token,{...absence,staffId:id},403);
    await decision('POST',applyPath,personalLeave,absence);
    const leaveRow=(await db.query('SELECT id,status FROM staff_leave_requests WHERE institution_id=$1 AND staff_id=$2',
      [s.institutionId,identityFixtures[0]])).rows[0];
    assert.equal(Boolean(leaveRow),personalLeave);
    if(personalLeave){
      assert.equal(leaveRow.status,'PENDING');
      if(hrManage)await request(reviewPath,token,{requestId:leaveRow.id,decision:'APPROVE'},400);
    }
    await decision('POST',reviewPath,personalLeave,{requestId:leaveRow?.id||randomUUID(),decision:'CANCEL'});
    if(leaveRow)await db.query("DELETE FROM staff_leave_requests WHERE id=$1 AND status='CANCELLED'",[leaveRow.id]);
    await db.query('DELETE FROM staff WHERE id=ANY($1::uuid[])',[identityFixtures]);
    const grantsByModule:Record<string,boolean>={
      library:has('library.view'),transport:transportManager||has('transport.view'),
      timetable:has('timetable.view'),exams:has('exams.view'),
      lms:has('lms.view'),planning:has('planning.view'),support:has('support.ticket.view'),
      'school-health':has('health.view')&&['HEALTH_ADMIN','HEALTH_OFFICER','SUPER_ADMIN','PARENT'].includes(role),
      hostel:has('hostel.view'),visitor:has('visitor.view')&&!['STUDENT','VENDOR'].includes(role),
      alumni:has('alumni.view')&&role!=='PARENT',
      surveys:has('surveys.view')&&(family||leader&&has('surveys.manage')),
      giving:has('giving.view')&&((['STUDENT','ALUMNI_USER'].includes(role)&&has('alumni.view'))||
        has('giving.manage')&&(allCampuses||['CAMPUS_ADMIN','PRINCIPAL','ALUMNI_COORDINATOR'].includes(role)))
    };
    const lessonScope={...scopedBody,section,subject:matrixSubject,student:sample};
    if(grantsByModule.planning){
      const plan=(op:string,data:object={},allow=true)=>action('planning/'+op,allow,{...lessonScope,...data});
      const manage=internal&&role!=='TEACHER'&&has('planning.manage');
      await plan('supportBoard',{},manage);
      if(!manage)for(const op of ['supportCase','coordinate','balance'])await plan(op,{id:randomUUID()},false);
      if(manage){
        const unit={title:'Unit '+role,objective:'Reading',target:2,due:'2027-01-01'};
        const unitId=(await plan('unit',unit)).id;
        await plan('publish',{id:unitId,version:1});
        await plan('remove',{id:(await plan('unit',{...unit,title:'Extra '+role})).id,version:1});
        await plan('interventions');
        if(today>='2026-04-01'&&today<='2027-03-31'){
          // Each role plans with a new teacher before publishing its own timetable.
          await db.query('DELETE FROM academic_schedules WHERE institution_id=$1 AND campus_id=$2 AND academic_year_id=$3',
            [s.institutionId,s.campusId,yearId]);
          const teacher=randomUUID(),period=1+4*planningPeriod++;
          await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
            VALUES($1,$2,$3,'Planning','Planning Teacher',$4)`,[teacher,s.institutionId,s.campusId,teacher.slice(0,10)]);
          await db.query("INSERT INTO staff_employment(staff_id,staff_category,employment_status,joining_date) VALUES($1,'TEACHING','ACTIVE','2026-04-01')",[teacher]);
          await db.query(`INSERT INTO staff_teaching_assignments(staff_id,campus_course_section_id,institution_subject_id)
            VALUES($1,$2,$3)`,[teacher,section,matrixSubject]);
          const slot={teacher,period,day:today,activity:'Read a story',topic:'Reading',unit:unitId};
          await request('planning/lesson',token,{...lessonScope,...slot,teacher:randomUUID()},403);
          const first=(await plan('lesson',slot)).id;
          await plan('complete',{id:first,version:1,reflection:'Read independently'});
          await plan('checkpoint',{id:first,version:2,assessed:1,support:0,note:'Completed'});
          const missed=(await plan('lesson',{...slot,period:period+1})).id;
          await plan('miss',{id:missed,version:1,reason:'Assembly'});
          const replacement=await plan('recover',{...slot,id:missed,version:2,period:period+2});
          await plan('cancel',{id:replacement.id,version:1});
          const observation={day:today,area:'Participation',outcome:'Independent'};
          await request('planning/observe',token,{...lessonScope,...observation,student:otherSchool},403);
          await plan('observe',observation);
          await plan('risk');
          const intervention={topic:'Practice '+role,goal:'Improve reading',baseline:50,target:80,due:'2027-03-31'};
          await request('planning/intervene',token,{...lessonScope,...intervention,student:otherSchool},403);
          const {id}=await plan('intervene',intervention);
          await plan('supportCase',{id});
          const advisorMobile=String(9163000000+profiles.length);
          const advisor=await fixtureProfile(s,'TEACHER',advisorMobile);
          await db.query("UPDATE auth_profiles SET profile_type='STAFF' WHERE id=$1",[advisor.activeProfile.profileId]);
          await db.query('INSERT INTO staff_contacts(staff_id,mobile_primary) VALUES($1,$2)',[teacher,advisorMobile]);
          await db.query("UPDATE staff_employment SET designation_id=(SELECT id FROM product_designations WHERE designation_code='COUNSELOR') WHERE staff_id=$1",[teacher]);
          await plan('balance',{due:today});
          await plan('homePractice',{id,version:1,due:today,instructions:'Read one story'});
          const active=async()=>(await plan('interventions')).plans.find((p:{id:string})=>p.id===id);
          const task=(await active()).practice[0].id;
          await db.query('UPDATE intervention_home SET flagged_at=now() WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[s.institutionId,s.campusId,task]);
          await plan('contacted',{id,version:2});
          await plan('withdrawPractice',{id,version:3,task});
          await plan('remedial',{...slot,id,version:4,period:period+3});
          await plan('cancelRemedial',{id,version:5,lesson:(await active()).lessons[0].id});
          await plan('coordinate',{id,version:6,operation:'escalate',note:'Review reading progress'});
          await plan('coordinate',{id,version:7,operation:'clear',note:'Reviewed'});
          const review={id,version:8,score:85,feedback:'Met goal'};
          await plan('review',review);
          await request('planning/review',token,{...lessonScope,...review},409);
          await plan('resolve',{id,version:9});
          if(has('timetable.manage')){
            resetFixtureBuckets();
            await db.query(`INSERT INTO institution_course_subject_map(institution_id,course_id,institution_subject_id)
              VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[s.institutionId,courseId,matrixSubject]);
            const scope={...s,yearId,manage:true},start='2026-06-01';
            const {plan:calendar,version}=await request('timetable/read',token,{...scope,start});
            const draft={...scope,version,plan:calendar};
            await assertAction('timetable/teacherHours',{...s,manage:true,teacher},true);
            const settings={periods:[{start:'09:00',end:'09:45'}],rooms:['Library'],daily:1,weekly:5,
              targets:[{section,subject:matrixSubject,count:1}]};
            const generated=await assertAction('timetable/generate',{...draft,settings},true);
            assert.equal(generated.additions.length,1);
            const proposal={...draft,plan:{...calendar,slots:generated.additions}};
            await assertAction('timetable/recommend',{...proposal,from:start,to:'2026-06-05'},true);
            const saved=await assertAction('timetable/save',proposal,true);
            await request('timetable/save',token,proposal,409);
            await assertAction('timetable/publish',{...draft,version:saved.version},true);
          }
        }
      }
    }
    if(grantsByModule.lms&&internal&&role!=='TEACHER'){
      const learn=(op:string,data:object={},allow=true)=>action('lms/'+op,allow,{...lessonScope,...data});
      for(const op of ['meetings','scheduleMeeting','bookMeeting','cancelMeeting','missMeeting','finishMeeting','agreeMeeting','updateGoal']){
        await learn(op,{id:randomUUID()},false);
      }
      const topic='Reading',title='Class reading '+role;
      if(has('lms.content.manage')){
        const {id}=await learn('material',{title,topic,kind:'Reading',text:'A garden grows beside the school.'});
        await learn('publish',{id});
        assert.equal((await learn('open',{id})).text,'A garden grows beside the school.');
        await learn('journey',{id},false);
        await learn('archive',{id});
      }
      if(has('lms.quiz.manage')){
        const {id}=await learn('question',{topic,kind:'Practice',difficulty:'Standard',prompt:'Choose one',choices:['One','Two'],correct:0});
        await learn('test',{title,topic,kind:'Practice',ids:[id]});
      }
      if(has('lms.life_skills.manage')){
        const {id}=await learn('skill',{title,topic:'Communication',scenario:'Meet a new classmate',choices:['Greet','Ignore','Interrupt'],
          correct:0,explanation:'Greet your peer',task:'Introduce yourself',criteria:['Clarity','Kindness']});
        await learn('publish',{id});
        await db.query(`INSERT INTO lms_skill_responses(institution_id,campus_id,year_id,section,subject,student,item,choice,reflection,decision)
          VALUES($1,$2,$3,$4,$5,$6,$7,0,encode(pgp_sym_encrypt('Fixture reflection',$8),'base64'),true)`,
          [s.institutionId,s.campusId,yearId,section,matrixSubject,sample,id,process.env.STUDENT_PII_SECRET]);
        await learn('pending',{id});
        await learn('review',{id});
        const assessment={id,ratings:[2,1],feedback:'Fixture feedback'};
        await request('lms/assess',token,{...lessonScope,...assessment,student:otherCampus},403);
        await learn('assess',assessment);
      }
      for(const id of [otherCampus,otherSchool]){
        for(const op of ['portfolio','progress'])await request('lms/'+op,token,{...lessonScope,student:id},403);
      }
      await learn('progress',{},has('lms.report.view'));
      if(has('lms.portfolio.view')){
        await learn('portfolio');
        if(has('lms.portfolio.manage')){
          const {id}=await learn('entry',{title,category:'Achievement',occurred:'2026-06-03',description:'Reading sample'});
          await learn('shareEntry',{id});
          await learn('archiveEntry',{id});
        }
      }
      await learn('groups',{},has('lms.groups.view'));
      if(has('lms.groups.manage')&&has('lms.groups.view')){
        const group=async(kind:string,name:string)=>(await learn('groupCreate',{name:name+' '+role,kind})).id;
        const club=await group('Club','Readers');
        await learn('groupMember',{id:club,version:null,remove:false});
        const houses=[await group('House','North'),await group('House','South')];
        await learn('groupPoints',{id:houses[0],delta:1,request:randomUUID(),reason:'Fixture'});
        const {id}=await learn('contestCreate',{title,day:'2026-04-01',houses});
        if(today>='2026-04-01')await learn('contestScore',{id,revision:0,scores:[4,5]});
      }
      await learn('events',{month:'2027-03'},has('lms.events.view'));
      for(const op of ['eventRegister','eventDecline','eventWithdraw'])await learn(op,{id:randomUUID()},false);
      if(has('lms.events.manage')&&has('lms.events.view')&&today<'2027-03-31'){
        const {id}=await learn('eventDraft',{title,day:'2027-03-31',time:'12:00',deadline:'2027-03-30',kind:'Activity',
          description:'Reading circle',venue:'Library',capacity:10,consent:true});
        for(const op of ['eventPublish','eventRoster','eventCancel'])await learn(op,{id});
        const past=randomUUID();
        await db.query(`INSERT INTO lms_events(id,institution_id,campus_id,year_id,section,subject,author,
          kind,title,description,venue,day,start_time,deadline,capacity,consent,state)
          VALUES($1,$2,$3,$4,$5,$6,$7,'Activity',$8,'Fixture','Lab','2026-04-01','00:00','2026-04-01',10,true,'Published')`,
          [past,s.institutionId,s.campusId,yearId,section,matrixSubject,profileId,'Past '+role]);
        await db.query(`INSERT INTO lms_event_registrations(institution_id,campus_id,event,student,status,actor,revision,consent_by,consent_at)
          VALUES($1,$2,$3,$4,'Registered',$5,1,$5,now())`,[s.institutionId,s.campusId,past,sample,guardian.activeProfile.profileId]);
        const result={id:past,revision:1,attended:true};
        await request('lms/eventResult',token,{...lessonScope,...result,student:otherSchool},403);
        await learn('eventResult',result);
      }
    }
    if(assets){
      const asset=(op:string,data:object)=>action('store/assets/'+op,true,data);
      const tag='EQ-'+role.replaceAll('_','-');
      if(has('assets.manage')){
        await asset('register',{tag,name:'Projector',category:'Equipment',location:'Lab',started:'2024-01-01',cost:10000,salvage:100,life:48});
        await asset('custody',{tag,location:'Classroom',employee:null,note:'Relocated',version:1});
        await asset('service',{tag,completed:true,frequency:12,note:'Serviced',version:2});
      }
      await asset('history',{tag});
      if(has('assets.verify')){
        const {id}=await asset('start',{label:'Check '+role,inventory:false});
        const report=await asset('report',{id});
        assert(report.rows.length);
        for(const row of report.rows)await asset('observe',{id,kind:'Asset',code:row.code,condition:'Found',actual:1});
        await asset('finish',{id});
      }else{
        const round=await db.query('SELECT id FROM asset_rounds WHERE institution_id=$1 AND campus_id=$2 LIMIT 1',[s.institutionId,s.campusId]);
        if(round.rowCount)await asset('report',{id:round.rows[0].id});
      }
    }
    if(purchasing&&(stockRights.product||stockRights.review)){
      const sku='KIT-'+role,po='PO-'+role,purpose='Class materials';
      const product={...s,sku,name:'Book '+role,unit:'Each',minimum:0};
      const order={...s,po,vendor:'Fixture vendor',category:'Supplies',purpose,lines:[{sku,price:100,quantity:20}]};
      const review={...s,po,decision:'Approved',reason:'Fixture review'};
      if(stockRights.product){
        await action('store/product',true,product);
        await action('store/order',true,order);
        if(stockRights.review)await request('store/review',token,review,409);
        await request('store/review',boardOwner,review);
      }
      if(stockRights.review){
        if(!stockRights.product)await request('store/product',boardOwner,product);
        await request('store/order',boardOwner,{...order,po:'REVIEW-'+role});
        await action('store/review',true,{...review,po:'REVIEW-'+role});
      }
      if(stockRights.receive){
        const ref='GR-'+role;
        await action('store/receive',true,{ref,po,purpose,lines:[{sku,quantity:20}]});
        if(stockRights.invoice)await action('store/invoice',true,{ref,bill:'BILL-'+role,day:today,amount:2000});
        await action('store/issue',true,{ref:'OUT-'+role,purpose,lines:[{sku,quantity:1}]});
        if(stockRights.damage)await action('store/damage',true,{ref:'DMG-'+role,sku,quantity:1,reason:'Damaged cover',operation:'Quarantine'});
        if(stockRights.dispatch){
          resetFixtureBuckets();
          await request('store/product',boardOwner,{...product,campusId:sibling});
          const transfer={ref:'TR-'+role,destination:sibling,sku,quantity:1,reason:'Shared books'};
          await assertAction('store/dispatch',{...s,...transfer},true);
          await request('store/accept',token,{...s,ref:transfer.ref},409);
          await assertAction('store/cancel',{...s,ref:transfer.ref},true);
          const incoming='IN-'+role;
          await request('store/dispatch',boardOwner,{...s,...transfer,ref:incoming});
          await request('store/accept',boardOwner,{...s,campusId:sibling,ref:incoming});
          const back='BACK-'+role;
          await request('store/dispatch',boardOwner,{...s,...transfer,campusId:sibling,destination:s.campusId,ref:back});
          await assertAction('store/accept',{...s,ref:back},true);
          await request('store/accept',token,{...s,ref:back},409);
        }
        if(store&&has('store.manage')){
          resetFixtureBuckets();
          const dist=(op:string,data:object)=>assertAction('store/distribution/'+op,{...s,yearId,...data},true);
          const {id:kit}=await dist('create',{section,name:'Kit '+role,items:[{label:'Book',category:'Books',skus:[sku],quantity:2}]});
          const target={kit,student:sample};
          const {version}=await dist('preview',target);
          assert.equal((await dist('allocate',{...target,version})).count,1);
          const row=async()=>(await dist('read',{kit})).rows[0];
          const allocated=await row();
          assert.equal(allocated.student,sample);
          const delivery={id:allocated.id,version:allocated.version,lines:[{sku,quantity:1}]};
          await dist('handover',delivery);
          await request('store/distribution/handover',token,{...s,yearId,...delivery},409);
          await dist('return',{id:allocated.id,version:(await row()).version,sku,quantity:1,damaged:false,reason:'Unused'});
          if(has('store.vendors'))await dist('vendor',{kit,vendor:null});
          vendorKit={kit,sku};
        }
      }
    }
    const proofFile={mime:'application/pdf',content:Buffer.from('%PDF-1.4\nMatrix evidence\n%%EOF').toString('base64')};
    if(leader&&has('dashboard.executive.view')){
      const exec=(op:string,data:object,allowed:boolean)=>assertAction('executive/'+op,{...s,yearId,...data},allowed);
      const report=await exec('report',{},true);
      assert(report.rows.every((r:{id:string})=>r.id===s.campusId));
      const students=has('students.view')||has('students.manage');
      await exec('target',{metric:'admissions',goal:200},has('dashboard.targets.manage')&&students);
      const canSchedule=['communication.view','communication.send','notifications.view','notifications.manage'].some(has);
      await exec('schedule',{cadence:'off',hour:10,weekday:1,alerts:false},canSchedule);
      const scenario={intake:40,growth:10,retention:95,teacherRatio:25,supportRatio:80,extraSeats:0,opening:1};
      await exec('simulate',{seats:500,teachers:3,support:1,horizon:3,scenarios:[scenario,scenario]},
        students&&has('dashboard.planning.simulate'));
    }
    if(allCampuses&&has('fees.books.view')){
      const month=today.slice(0,7);
      const books=(op:string,data:object,allowed=true)=>action('fees/books/'+op,allowed,{month,...data});
      const manage=has('fees.books.manage'),approve=has('fees.books.approve'),docs=has('fees.books.documents');
      const fiscal={month:'2020-01',campusId:null};
      await books('backfill',{...fiscal,confirmed:true},has('fees.books.close'));
      const summary=await books('annual',fiscal);
      await books('export',fiscal,has('fees.books.export'));
      const reason='Fixture review';
      await books('close',{...fiscal,version:summary.version,reason},has('fees.books.close'));
      await books('reopen',{...fiscal,version:(await books('annual',fiscal)).version,reason},has('fees.books.reopen'));
      const category='Supplies',amount=1000;
      await books('budget',{category,amount:5000},approve);
      const payment={method:'Cash',amount,day:today,reference:'CASH-'+role};
      await books('fund',payment,manage);
      const bill={category,amount,day:today,vendor:'Fixture vendor',purpose:'Materials',bill:'FIX-'+role};
      const {id}=await books('create',bill,manage);
      const review={id:id||randomUUID(),decision:'Approved',reason};
      if(!manage){
        for(const op of ['review','pay','schedule','stop','attach','document'])await books(op,review,false);
      }else{
        await books('attach',{id,...proofFile},docs);
        const document=await books('document',{id},docs);
        if(docs)assert.equal(document.content,proofFile.content);
        if(approve)await request('fees/books/review',token,{...s,month,...review},409);
        await request('fees/books/review',boardOwner,{...s,month,...review});
        const other=await request('fees/books/create',boardOwner,{...s,month,...bill,bill:'CHECK-'+role});
        await books('review',{...review,id:other.id},approve);
        await books('pay',{...payment,id,reference:'PAID-'+role});
        await books('schedule',{id});
        const scheduled=await books('read',{});
        await books('stop',{id:scheduled.schedules[0].id});
      }
      await books('read',{});
    }
    if(leader&&has('governance.view')){
      const write=has('governance.manage');
      const gov=(op:string,body:object,allow=write)=>decision('POST','/v1/governance/'+op,allow,{...s,...body});
      const info={owner:technician,due:'2099-02-01',notes:'Matrix inspection'};
      const created=await gov('create',{...info,kind:'Inspection',title:'Matrix '+role,authority:'Board',file:proofFile});
      if(write){
        const detail=await gov('detail',{id:created.id});
        assert.equal((await gov('file',{id:detail.history[0].id})).content,proofFile.content);
        await gov('update',{...info,id:created.id,revision:created.revision,action:'Findings'});
      }
    }
    if(leader&&has('accreditation.view')){
      const write=has('accreditation.manage');
      const quality=(op:string,body:object,allow=write)=>decision('POST','/v1/accreditation/'+op,allow,{...s,...body});
      const {id}=await quality('create',{name:'Review '+role,framework:'Local',deadline:'2099-03-01'});
      await quality('evidence',{},write&&has('governance.view')&&has('governance.manage'));
      if(write){
        const read=()=>quality('detail',{id});
        await quality('indicator',{id,revision:(await read()).cycle.revision,domain:'Learning',name:'Reading',owner:technician,weight:100,target:80});
        const first=await read();
        await quality('assess',{id,revision:first.cycle.revision,indicator:first.indicators[0].id,score:90,notes:'Sample',file:proofFile});
        const assessed=await read();
        assert.equal((await quality('file',{id:assessed.indicators[0].history[0].id})).content,proofFile.content);
        await quality('decide',{id,revision:assessed.cycle.revision,decision:'Submit',notes:'Submit for review'});
      }
    }
    if(grantsByModule.surveys){
      const survey=(op:string,details:object={},allow=true)=>assertAction('surveys/'+op,{...s,...details},allow);
      const form={title:'Fixture feedback '+role,category:'Parent satisfaction',audience:'PARENT',deadline:'2099-01-01',questions:['Clear communication']};
      await survey('teachers',{},!family);
      if(family){
        await survey('create',form,false);
        const own={...s,...form,audience:role,category:role==='STUDENT'?'Student feedback':form.category};
        const {id}=await request('surveys/create',boardOwner,own);
        const wrong=await request('surveys/create',boardOwner,{...s,...form,title:'Other '+role,...(role==='PARENT'?{category:'Student feedback',audience:'STUDENT'}:{})});
        const list=await survey('list');
        assert(!list.rows.some((r:{id:string})=>r.id===wrong.id));
        await request('surveys/respond',token,{...s,id:wrong.id,ratings:[4]},403);
        await survey('respond',{id,ratings:[4]});
        await survey('close',{id},false);
        await request('surveys/close',boardOwner,{...s,id});
        await survey('report',{id},false);
      }else{
        const {id}=await survey('create',form);
        await survey('list');
        await survey('respond',{id,ratings:[3]},false);
        await survey('close',{id});
        await survey('report',{id});
      }
    }
    if(grantsByModule['school-health']){
      const chartScope={...s,studentId:studentId||sample};
      const chart=(op:string,details:object={},allow=true)=>assertAction('school-health/'+op,{...chartScope,...details},allow);
      const read=()=>chart('chart');
      const mutate=async(op:string,details:object,allow:boolean)=>{
        const {version}=await read();
        return chart(op,{...details,version},allow);
      };
      const update=!family&&has('health.update'),clinical=!family&&has('health.manage');
      const order={medicine:'Fixture',dose:'Fixture',route:'Fixture',prescriber:'Test',scheduled:new Date(Date.now()+3600000).toISOString()};
      const visit={summary:'Fixture visit',privateNote:'Confidential fixture'};
      const profile={allergies:'Fixture',history:'Fixture',bloodGroup:'Unknown',contacts:[{name:'Test',relationship:'Guardian',phone:'9100010111'}]};
      await chart('search',{q:'Matrix',page:0},!family);
      await chart('reveal',{},update);
      for(const id of [otherSchool,otherCampus,...family?[sample]:[]]){
        for(const op of ['chart','profile','visit','order','reveal'])
          await request('school-health/'+op,token,{...s,studentId:id,version:'',...profile,...visit,...order},403);
      }
      await mutate('profile',profile,update);
      await mutate('visit',visit,clinical);
      if(family){
        for(const [op,data] of [['profile',profile],['visit',visit],['order',order]] as const){
          await request('school-health/'+op,boardOwner,{...chartScope,...data,version:(await read()).version});
        }
        const publicChart=await read();
        assert(!JSON.stringify(publicChart).includes(visit.privateNote));
        assert(!JSON.stringify(publicChart).includes(profile.contacts[0].phone));
      }
      const refFor=async(kind:string)=>(await read()).events.find((e:{kind:string})=>e.kind===kind)?.id||randomUUID();
      await mutate('close',{ref:await refFor('visit'),outcome:'Returned to class',summary:'Fixture'},clinical);
      await mutate('order',order,clinical);
      const ref=await refFor('order');
      await mutate('consent',{ref,confirmed:true},family&&has('health.consent'));
      await mutate('revoke',{ref},family&&has('health.consent'));
      await mutate('cancel',{ref},clinical);
      if(!clinical)await mutate('dose',{ref,result:'Held',details:'Fixture',checked:true},false);
      if(clinical){
        const dueOrder=randomUUID();
        await db.query(`INSERT INTO school_health_events(id,institution_id,campus_id,student_id,actor,kind,ref,ciphertext)
          VALUES($1,$2,$3,$4,$5,'order',NULL,pgp_sym_encrypt($6,$7)),
            (gen_random_uuid(),$2,$3,$4,$8,'consent',$1,pgp_sym_encrypt('{}',$7))`,
          [dueOrder,s.institutionId,s.campusId,sample,profileId,JSON.stringify({...order,scheduled:new Date(Date.now()-60000).toISOString()}),
            process.env.HEALTH_RECORD_SECRET,guardian.activeProfile.profileId]);
        const dose={ref:dueOrder,result:'Held',details:'Fixture',checked:true};
        await mutate('dose',dose,true);
        await request('school-health/dose',token,{...chartScope,...dose,version:(await read()).version},409);
      }
    }
    // Only lookups and expected denials here. Keep stateful workflows sequential.
    for(let start=0;start<familyPaths.length;start+=4)await Promise.all(familyPaths.slice(start,start+4).map(async key=>{
      const path=key.slice('POST /v1/'.length),[domain,op]=path.split('/');
      let allowed=grantsByModule[domain];
      const lookup=['schools','wards','options'].includes(op);
      const body={...s,studentId,manage:false,mode:'view',yearId:randomUUID()};
      const learning=domain==='lms'||domain==='planning';
      // Neither family fixture has an approved graduate membership in this school.
      if(domain==='giving'&&!lookup&&['STUDENT','ALUMNI_USER'].includes(role))allowed=false;
      if(domain==='alumni'&&!lookup&&role==='ALUMNI_USER')allowed=false;
      if(learning&&!lookup){
        body.yearId=yearId;
        if(allowed&&!['supportBoard','supportCase','coordinate','balance'].includes(op)){
          const outside={...body,section:otherClass.sectionId,subject:matrixSubject};
          await request(path,token,family?{...outside,studentId:sample}:outside,403);
          // These identities lack a teaching assignment or ward enrollment in the local section.
          if(op!=='list'&&(family||role==='TEACHER')){
            await request(path,token,{...body,section:localClass.sectionId,subject:matrixSubject},403);
            decisions.set(key,403);
          }
        }
        if(domain==='lms'){
          if(['reflect','submit','complete','practise'].includes(op))allowed&&=role==='STUDENT'&&has('lms.attempt');
          if(op==='tutor')allowed&&=role==='STUDENT'&&has('lms.ai_tutor.use');
          if(op==='material')allowed&&=!family&&has('lms.content.manage');
          if(['question','test'].includes(op))allowed&&=!family&&has('lms.quiz.manage');
          if(['pending','review','skill','assess'].includes(op))allowed&&=!family&&has('lms.life_skills.manage');
          if(['entry','shareEntry','archiveEntry'].includes(op))allowed&&=!family&&has('lms.portfolio.manage')&&has('lms.portfolio.view');
          if(op==='portfolio')allowed&&=has('lms.portfolio.view');
        }else if(['acknowledge','practiceDone','parentFeedback'].includes(op))allowed&&=role==='PARENT';
        else if(!['list','interventions','supportBoard','supportCase','coordinate','balance'].includes(op))
          allowed&&=!family&&(role==='TEACHER'?has('planning.teach')&&!['publish','unit','remove'].includes(op):has('planning.manage'));
      }
      if(domain==='library'&&!lookup&&!['list','open'].includes(op)){
        const personal=['reserve','cancel','renew'].includes(op)&&['TEACHER','STUDENT'].includes(role)||
          ['progress','current'].includes(op)&&role==='STUDENT';
        body.manage=!personal;
        if(body.manage)allowed=!family&&has('library.manage');
      }
      if(domain==='timetable'&&['save','publish'].includes(op)){
        body.manage=true;
        allowed=has('timetable.manage');
      }
      if(domain==='exams'&&!lookup&&!['list','detail','export'].includes(op)){
        const entry=['draft','submit','request'].includes(op);
        body.mode=entry?'entry':'manage';
        allowed=!family&&has(entry?'exams.marks.entry':'exams.manage');
      }
      if(domain==='transport'&&!lookup&&op!=='list'){
        const operate=crew&&has('transport.operate');
        if(op==='journeys')allowed=allowed&&family;
        else if(['sharing','position'].includes(op))allowed=allowed&&operate;
        else if(!transportManager)allowed=allowed&&operate&&['roster','start','mark','finish','delay','arrive'].includes(op);
      }
      if(!allowed||lookup||learning&&op==='list'){
        const data=await request(path,token,body,allowed?200:403);
        if(allowed&&learning&&op==='list'){
          assert(!data.sections.some((section:{id:string})=>section.id===otherClass.sectionId));
          if(family||role==='TEACHER')assert.equal(data.sections.length,0);
        }
        if(allowed&&op==='wards')assert.deepEqual(data.wards.map((w:{studentId:string})=>w.studentId),family?[studentId]:[]);
        if(allowed&&family&&op==='options'&&['hostel','school-health','visitor','lms','planning','exams'].includes(domain))
          await request(path,token,{...body,studentId:randomUUID()},403);
        if(allowed&&op==='options'&&!allCampuses)
          assert(data.campuses.every((c:{id:string})=>c.id===s.campusId),key+' '+role);
        decisions.set(key,allowed?200:403);
      }
      if(!lookup){
        await request(path,token,{...body,campusId:foreign.campusId},403);
        if(!allCampuses)await request(path,token,{...body,campusId:sibling},403);
        campusChecks.add(key);
      }
    }));
    const manage=has('noticeboard.manage'),view=manage||has('noticeboard.view');
    const teachingNotice=manage&&role==='TEACHER';
    const noticeData=teachingNotice?{...boardDraft,...parentsOnly,sectionIds:[localClass.sectionId]}:{...boardDraft,targetRoles:[role]};
    let noticeId=await makeNotice(s.campusId);
    if(teachingNotice){
      await request('notices/upsert',token,{...noticeData,noticeId},404);
      await db.query('INSERT INTO staff_contacts(staff_id,mobile_primary) VALUES($1,$2)',[employee,mobile]);
      await db.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,staff_id)
        VALUES($1,$2,$3,$4)`,[s.institutionId,localClass.sectionId,assignmentRole,employee]);
      await request('notices/upsert',token,{...noticeData,sectionIds:[otherClass.sectionId]},403);
      noticeId=(await request('notices/upsert',token,noticeData)).noticeId;
    }
    const board={...noticeData,noticeId};
    const boardFile={...s,fileName:'Fixture.pdf',fileUrl:'https://example.invalid/fixture.pdf'};
    for(const path of ['notices','notices/lookups']){
      await request(path,token,undefined,view?200:403);
      decisions.set('GET /v1/'+path,view?200:403);
    }
    await request('notices/upsert',token,board,manage?200:403);
    await request('notices/'+noticeId+'/attachments',token,boardFile,manage?200:403);
    await request('notices/publish',token,board,manage?200:403);
    if(!manage)await request('notices/publish',boardOwner,board);
    await request('notices/'+noticeId,token,undefined,view?200:403);
    const revision=(await db.query('SELECT notice_revision FROM circulars WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
      [s.institutionId,s.campusId,noticeId])).rows[0].notice_revision;
    const receiptStatus=teachingNotice?404:view?200:403;
    await request('notices/receipt',token,{...board,revision,action:'read'},receiptStatus);
    if(teachingNotice){
      await request('notices/receipt',first,{...board,revision,action:'read',studentId:sample});
      await db.query('DELETE FROM class_section_staff_assignments WHERE institution_id=$1 AND staff_id=$2',[s.institutionId,employee]);
      await db.query('DELETE FROM staff_contacts WHERE staff_id=$1',[employee]);
    }
    await request('notices/archive',token,board,manage?200:403);
    for(const path of ['upsert','publish','archive',':id/attachments'])decisions.set('POST /v1/notices/'+path,manage?200:403);
    decisions.set('GET /v1/notices/:id',view?200:403);
    decisions.set('POST /v1/notices/receipt',receiptStatus);
    for(const id of allCampuses?[foreignNotice]:[foreignNotice,siblingNotice]){
      await request('notices/'+id,token,undefined,view?404:403);
      for(const op of ['publish','archive','upsert'])
        await request('notices/'+op,token,{...board,noticeId:id,title:'Changed'},manage?404:403);
      await request('notices/'+id+'/attachments',token,boardFile,manage?404:403);
    }
    const manager=has('circular.manage'),reader=manager||has('circular.view');
    const circularRead=reader?200:403,circularWrite=manager?200:403;
    const feed=await request('circulars?status=DRAFT',token,undefined,circularRead);
    if(reader){
      assert(!feed.rows.some((row:{circularId:string})=>row.circularId===noticeId));
      if(!manager)assert(!feed.rows.some((row:{circularId:string})=>[hidden,unpublished].includes(row.circularId)));
    }
    await request('circulars/lookups',token,undefined,circularRead);
    await request('circulars/'+announcement,token,undefined,circularRead);
    await request('circulars/compliance/list',token,undefined,circularWrite);
    await request('circulars/'+announcement+'/responses',token,undefined,circularWrite);
    await request('circulars/acknowledge',token,{...s,circularId:announcement},circularRead);
    const response={...s,studentId,circularId:pollId,responseMode:'SINGLE_SELECT'};
    await request('circulars/response',token,{...response,selectedOptionId:unrelatedOption},reader?400:403);
    await request('circulars/response',token,{...response,selectedOptionId:validOption},circularRead);
    const draft=await request('circulars/upsert',token,boardDraft,circularWrite);
    if(manager){
      const empty={...boardDraft,circularId:draft.circularId,targetRoles:['MATRIX_UNASSIGNED']};
      await request('circulars/upsert',token,empty);
      const published=await request('circulars/publish',token,empty);
      assert.equal(published.notification,'No matching recipients');
      const reminder=await request('circulars/remind',token,{...empty,targetProfileIds:[ctx.activeProfile.profileId]});
      assert.equal(reminder.remindedCount,0);
      assert.equal((await db.query("SELECT FROM communication_threads WHERE institution_id=$1 AND thread_type='CIRCULAR'",[s.institutionId])).rowCount,0);
    }
    for(const id of [noticeId,...allCampuses?[]:[adjacent],...manager?[]:[hidden,unpublished]]){
      await request('circulars/'+id,token,undefined,reader?404:403);
      await request('circulars/acknowledge',token,{...s,circularId:id},reader?404:403);
      await request('circulars/publish',token,{...s,circularId:id},manager?404:403);
      await request('circulars/remind',token,{...s,circularId:id},manager?404:403);
    }
    for(const path of ['GET /v1/circulars','GET /v1/circulars/lookups','GET /v1/circulars/:id',
      'POST /v1/circulars/acknowledge','POST /v1/circulars/response'])decisions.set(path,circularRead);
    for(const path of ['GET /v1/circulars/compliance/list','GET /v1/circulars/:id/responses','POST /v1/circulars/upsert'])
      decisions.set(path,circularWrite);
    for(const path of ['publish','remind'])decisions.set('POST /v1/circulars/'+path,circularWrite);
    if(has('students.manage')){
      const workbook=new ExcelJS.Workbook();
      const template=await request('people-import/template',token,{...s,kind:'students'});
      await workbook.xlsx.load(Buffer.from(template.file,'base64'));
      const sheet=workbook.worksheets[0];
      const admission='IM-'+role,contact='Guardian '+role;
      sheet.getRow(2).values=[admission,'Import','Test','Matrix class','Matrix',admission,contact,String(9201100000+profiles.length),'',''];
      const input={...s,kind:'students',file:Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64')};
      const preview=await decision('POST','/v1/people-import/preview',true,input);
      assert.equal(preview.invalid,0);
      const confirm={...input,jobId:preview.jobId};
      await request('people-import/confirm',boardOwner,confirm,400);
      assert.equal((await decision('POST','/v1/people-import/confirm',true,confirm)).count,1);
      assert.equal((await request('people-import/confirm',token,confirm)).completed,true);
      if(has('invitations.manage')){
        const lookup=async()=>{
          const {rows}=await request('invitations/list',token,{...s,search:contact,page:1});
          assert.equal(rows.length,1);
          return rows[0];
        };
        const {id,version}=await lookup();
        const issue={...s,channel:'MANUAL',items:[{id,version}]};
        const links=await decision('POST','/v1/invitations/issue',true,issue);
        assert.equal(links.links.length,1);
        const pending=await lookup();
        assert.equal(pending.status,'Pending');
        await request('invitations/revoke',token,issue,409);
        await decision('POST','/v1/invitations/revoke',true,{...s,items:[{id,version:pending.version}]});
        assert.equal((await lookup()).status,'Revoked');
      }
      assert.equal((await db.query('UPDATE students SET is_active=false WHERE institution_id=$1 AND campus_id=$2 AND admission_number=$3',
        [s.institutionId,s.campusId,admission])).rowCount,1);
    }
    for(const key of protectedPaths)if(!decisions.has(key)){
      const route=key.slice(key.indexOf('/')).replace(/^\/(?:v1\/)?(?:api\/)?/,'');
      const domain=route.split('/')[0]||'root';
      missingByModule.set(domain,(missingByModule.get(domain)??0)+1);
      missingRoles.set(key,[...missingRoles.get(key)??[],role]);
    }
    verified+=decisions.size;
    scopeChecks+=campusChecks.size;
    for(const key of decisions.keys())assert(protectedPaths.includes(key),key);
    if(process.env.ENDPOINT_REPORT==='1')for(const key of protectedPaths)
      console.log('MATRIX',role,key,'role='+ (decisions.get(key)??'untested'),
        'campus='+(campusChecks.has(key)?'denied-outside-scope':'untested'),'school=gateway');
    if(role==='CAMPUS_ADMIN'){
      const current=await fixtureProfile(s,'TEACHER','9188888821');
      const outside=await fixtureProfile({...s,campusId:sibling},'TEACHER','9188888822');
      const pending=async(account:string)=>(await db.query(`INSERT INTO auth_password_reset_approval_requests
        (institution_id,account_id,mobile) SELECT $1,id,mobile FROM auth_accounts WHERE id=$2 RETURNING id`,
        [s.institutionId,account])).rows[0].id;
      const localId=await pending(current.accountId),outsideId=await pending(outside.accountId);
      const approvals=await request('auth/password/reset/approvals?status=PENDING&token='+token,token);
      assert.deepEqual(approvals.requests.map((r:{requestId:string})=>r.requestId),[localId]);
      const review='auth/password/reset/approval/review';
      await request(review,token,{requestId:outsideId,decision:'APPROVE'},403);
      await request(review,token,{requestId:localId,decision:'APPROVE'});
      await request(review,token,{requestId:localId,decision:'APPROVE'},403);
      assert.equal((await db.query('SELECT account_id FROM auth_password_reset_tokens WHERE account_id=ANY($1::uuid[])',
        [[current.accountId,outside.accountId]])).rowCount,1);
      await request('auth/users/upsert',token,{institutionId:s.institutionId,mobile:'9188888822',accountId:outside.accountId,
        roleCodes:['TEACHER'],campusIds:[s.campusId],isActive:false},403);
      assert.equal((await db.query('SELECT is_active FROM auth_accounts WHERE id=$1',[outside.accountId])).rows[0].is_active,true);
      const directory=await request('auth/users?token='+token+'&pageSize=100',token);
      assert(!JSON.stringify(directory).includes(outside.accountId));
      assert(JSON.stringify(directory).includes(current.accountId));
      const list=await request('auth/users/campuses?token='+token,token);
      assert.deepEqual(list.campuses.map((c:{campusId:string})=>c.campusId),[s.campusId]);
      await request('auth/users/upsert',token,{institutionId:s.institutionId,mobile:'9188888811',
        roleCodes:['TEACHER'],campusIds:[sibling]},403);
      await db.query('INSERT INTO auth_profile_campuses(profile_id,campus_id,is_active) VALUES($1,$2,true),($1,$3,true)',
        [profileId,s.campusId,sibling]);
      const mapped=await request(inst+'campuses'+targetYear,token);
      assert.deepEqual(mapped.campuses.map((c:{campusId:string})=>c.campusId).sort(),[s.campusId,sibling].sort());
      await db.query('UPDATE auth_profile_campuses SET is_active=false WHERE profile_id=$1 AND campus_id=$2',[profileId,sibling]);
      assert.equal((await resolveProfileAccess({targetCampusId:sibling},ctx)).ok,false);
      assert.equal((await request(inst+'campuses'+targetYear,token)).total,1);
    }
    if(!company){
      assert.equal((await resolveProfileAccess({targetInstitutionId:foreign.institutionId},ctx)).ok,false,role);
      assert.equal((await resolveProfileAccess({targetCampusId:foreign.campusId},ctx)).ok,false,role);
    }
    profiles.push(ctx);
  }
  const scheduledId=await circular({sendAt:new Date(Date.now()+600000).toISOString(),targetRoles:['SUPER_ADMIN']});
  assert.equal((await db.query("UPDATE circulars SET send_at=now() WHERE institution_id=$1 AND id=$2 AND status='DRAFT' AND approved_by IS NOT NULL",[s.institutionId,scheduledId])).rowCount,1);
  const {processCirculars}=await import('../src/services/circular-jobs.js');
  await processCirculars(100);
  assert.equal((await db.query("SELECT FROM circulars WHERE institution_id=$1 AND id=$2 AND status='PUBLISHED'",[s.institutionId,scheduledId])).rowCount,1);
  assert.equal((await db.query("SELECT FROM circular_audit_logs WHERE institution_id=$1 AND circular_id=$2 AND action='DISPATCH'",[s.institutionId,scheduledId])).rowCount,1);
  console.log('Scheduled circular and notification dispatch passed');
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'FATHER','9100010112')",[sample]);
  const scheduledNotice=(await request('notices/upsert',boardOwner,{...boardDraft,...parentsOnly,pinned:true,
    sendAt:new Date(Date.now()+600000).toISOString()})).noticeId;
  await request('notices/'+scheduledNotice,first,undefined,404);
  await request('notices/upsert',boardOwner,{...boardDraft,...parentsOnly,sectionIds:[randomUUID()]},403);
  await db.query('UPDATE circulars SET send_at=now() WHERE institution_id=$1 AND id=$2',[s.institutionId,scheduledNotice]);
  await processCirculars(20);
  const childBoard='notices?board=1&studentId='+sample;
  const sharedNotice=(await request(childBoard,first)).rows[0];
  assert.equal(sharedNotice.noticeId,scheduledNotice);
  assert(sharedNotice.pinned);
  const confirmNotice={...s,noticeId:scheduledNotice,revision:sharedNotice.revision,action:'acknowledge'};
  await request('notices/receipt',first,{...confirmNotice,studentId:otherCampus},404);
  await request('notices/receipt',first,{...confirmNotice,studentId:sample});
  assert((await request(childBoard,secondParent)).rows[0].acknowledgedAt);
  await request('notices/'+scheduledNotice+'?tracking=1',first,undefined,403);
  const tracked=(await request('notices/'+scheduledNotice+'?tracking=1',boardOwner)).row.tracking;
  assert.equal(tracked.filter((r:any)=>r.acknowledged_at).length,1);
  await request('notices/publish',boardOwner,confirmNotice);
  await processCirculars(10);
  assert.equal((await db.query("SELECT FROM circular_audit_logs WHERE institution_id=$1 AND circular_id=$2 AND action='NOTICE_DISPATCH'",[s.institutionId,scheduledNotice])).rowCount,1);
  await request('notices/archive',boardOwner,confirmNotice);
  assert(!(await request(childBoard,first)).rows.some((n:any)=>n.noticeId===scheduledNotice));
  console.log('Notice scheduling, family receipts and dispatch passed');

  for(const [id,institution,campus] of [[otherSchool,foreign.institutionId,foreign.campusId],[otherCampus,s.institutionId,sibling]]){
    assert.equal((await db.query(`SELECT id FROM students WHERE institution_id=$1 AND campus_id=$2 AND id=$3
      AND full_name='Matrix Test' AND NOT soft_deleted AND is_active`,[institution,campus,id])).rowCount,1);
  }
  for(const [id,institution,campus] of [[foreignNotice,foreign.institutionId,foreign.campusId],[siblingNotice,s.institutionId,sibling]]){
    const unchanged=await db.query(`SELECT title,status FROM circulars c WHERE institution_id=$1 AND campus_id=$2 AND id=$3
      AND NOT EXISTS(SELECT FROM circular_attachments WHERE circular_id=c.id)`,[institution,campus,id]);
    assert.deepEqual(unchanged.rows,[{title:boardDraft.title,status:'DRAFT'}]);
  }
  console.log('Unverified by module:',JSON.stringify(Object.fromEntries([...missingByModule].sort((a,b)=>b[1]-a[1]))));
  for(const [key,roles] of missingRoles)console.log('Unverified:',key,roles.join(','));
  console.log('Handler role decisions:',verified,'campus denial cases:',scopeChecks,
    'protected role pairs without matrix decision:',protectedPaths.length*profiles.length-verified);
  const teacher=profiles.find(p=>p.activeProfile.roleCode==='TEACHER')!;
  const teacherId=teacher.activeProfile.profileId;
  await db.query('INSERT INTO auth_profile_campuses(profile_id,campus_id,is_active) VALUES($1,$2,false)',[teacherId,s.campusId]);
  assert.equal((await resolveProfileAccess({},teacher)).ok,false);
  await db.query('UPDATE auth_profile_campuses SET is_active=true WHERE profile_id=$1',[teacherId]);
  await db.query('UPDATE campuses SET is_active=false WHERE id=$1 AND institution_id=$2',[s.campusId,s.institutionId]);
  assert.equal((await resolveProfileAccess({},teacher)).ok,false);
  await db.query('UPDATE campuses SET is_active=true WHERE id=$1 AND institution_id=$2',[s.campusId,s.institutionId]);
  async function verify(scope:string){
    for(const ctx of profiles){
      const result=await resolveProfileAccess({},ctx);
      assert(result.ok);
      for(const {feature_code:code,permission_code:permission,allow_institution_override:override} of bindings){
        if(scope==='INSTITUTION'&&override===false)continue;
        assert(result.access.disabledFeatures.has(code),scope+' '+ctx.activeProfile.roleCode+' enabled '+code);
        if(permission&&!sharedBinding(code,permission))
          assert(!result.access.permissions.includes(permission),scope+' '+ctx.activeProfile.roleCode+' retained '+permission);
      }
    }
  }
  for(const [scope,id] of [['CAMPUS',s.campusId],['INSTITUTION',s.institutionId]]){
    await db.query(`INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled)
      SELECT feature_code,$1,$2,false FROM product_capabilities WHERE is_active`,[scope,id]);
    try{await verify(scope);}
    finally{await db.query('DELETE FROM feature_flags WHERE scope_type=$1 AND scope_ref_id=$2',[scope,id]);}
  }
  // Only in the disposable release fixture verified above. Restore before other suites run.
  const enabled=await db.query("UPDATE feature_flags SET is_enabled=false WHERE scope_type='PRODUCT' AND is_enabled RETURNING id");
  try{await verify('PRODUCT');}
  finally{await db.query("UPDATE feature_flags SET is_enabled=true WHERE id=ANY($1::uuid[])",[enabled.rows.map(r=>r.id)]);}
  console.log('Policy matrix passed:',profiles.length,'roles x',codes.size,'capabilities across product, school and campus');
  globalThis.fetch=nativeFetch;
  delete process.env.FEE_RAZORPAY_SCHOOLS;
  if(process.env.REQUIRE_HANDLER_MATRIX==='1')
    assert.equal(verified,protectedPaths.length*profiles.length,'Incomplete protected handler role matrix');
}
try {
  await request('ready');
  const a=await school('E2E_A'),b=await school('E2E_B');
  const owner=await login(a,'SUPER_ADMIN','9000000011');
  const other=await login(b,'SUPER_ADMIN','9000000012');
  const parent=await login(a,'PARENT','9000000013');
  {
    const pilot=await school('MVP_01');
    const ceo=await login(pilot,'COMPANY_CEO','9100977101');
    const contract={institutionId:pilot.institutionId,plan:'Standard',trial:true,expiry:'2099-01-01',
      studentLimit:500,campusLimit:3,version:0};
    const snapshot=async(token:string)=>(await request('auth/me/bootstrap',token)).snapshot;
    const before=await snapshot(ceo),control=await snapshot(owner);
    await db.query('UPDATE institutions SET core_defaults=true WHERE id=$1',[pilot.institutionId]);
    const initial=await snapshot(ceo);
    assert(!initial.effectivePermissions.includes('fees.view'));
    await request('licenses/save',owner,contract,403);
    await request('licenses/save',ceo,{...contract,featurePlan:'UNKNOWN'},400);
    await request('licenses/save',ceo,contract);
    await request('licenses/save',ceo,{...contract,version:1});
    const plan=(await request('licenses/list',ceo,{search:'MVP_01',page:1})).rows[0];
    assert(!('featurePlan' in plan));
    assert.equal(plan.plan,contract.plan);
    const restricted=await snapshot(ceo);
    assert.deepEqual(initial.effectivePermissions,restricted.effectivePermissions);
    for(const permission of ['fees.view','students.promote','staff.attendance.manage','communication.family']){
      assert(before.effectivePermissions.includes(permission),permission);
      assert(!restricted.effectivePermissions.includes(permission),permission);
    }
    for(const permission of ['attendance.manage','homework.manage','students.manage','hr.manage','licenses.manage'])
      assert(restricted.effectivePermissions.includes(permission),permission);
    for(const code of ['FEES_MANAGEMENT','EXAMS_MANAGEMENT','GIVING','ADMISSIONS','BOT_ASSISTANT'])
      assert(restricted.effectiveFeatureFlags.some((f:any)=>f.featureCode===code&&!f.isEnabled),code);
    await request('bot',ceo,undefined,403);
    assert.deepEqual((await snapshot(owner)).effectivePermissions,control.effectivePermissions);
    await request('licenses/save',ceo,{...contract,version:1},409);
    await db.query(`INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled)
      VALUES('FEES_MANAGEMENT','INSTITUTION',$1,true)`,[pilot.institutionId]);
    assert((await snapshot(ceo)).effectivePermissions.includes('fees.view'));
    assert.deepEqual((await snapshot(owner)).effectivePermissions,control.effectivePermissions);
    console.log('School defaults, independent subscription, isolation and add-on passed');
  }
  const newUser={institutionId:a.institutionId,mobile:'9188888819',roleCodes:['TEACHER'],campusIds:[a.campusId]};
  await request('auth/users/upsert',owner,newUser,400);
  const created=await request('auth/users/upsert',owner,{...newUser,defaultPassword:randomUUID()});
  await request('auth/users/upsert',owner,{...newUser,accountId:created.accountId,displayName:'Teacher'});
  await request('auth/users/upsert',owner,{institutionId:a.institutionId,mobile:'9000000012',
    roleCodes:['TEACHER'],campusIds:[a.campusId],isActive:false},403);
  const administrative=endpoints(app).filter(key=>/^POST \/v1\/(?:governance|accreditation|store(?:\/assets)?|facilities)\/\w+$/.test(key));
  assert(administrative.length>=53);
  for(const key of administrative){
    const path=key.slice('POST /v1/'.length);
    await request(path,parent,a,403);
    await request(path,other,a,403);
    if(!/\/(schools|campuses|options)$/.test(path))await request(path,owner,{...a,campusId:b.campusId},403);
    if(process.env.ENDPOINT_REPORT==='1')console.log('Administrative denial checks passed:',key);
  }
  console.log('Administrative endpoints checked:',administrative.length);
  const draft={...a,title:'School A announcement',contentText:'Private to A',targetRoles:['PARENT'],requiresAcknowledgement:true};
  const {noticeId}=await request('notices/upsert',owner,draft);
  assert.ok(noticeId);
  const detail='notices/'+noticeId;
  await request(detail,parent,undefined,404);
  await request('notices/upsert',parent,draft,403);
  await request('notices/publish',owner,{institutionId:a.institutionId,noticeId});
  assert.equal((await request(detail,parent)).row.title,draft.title);
  assert.equal((await request('notices',parent)).total,1);
  const notice=(await request('notices',parent)).rows[0];
  assert.equal(notice.engagement,null);
  assert.equal(notice.requiresAcknowledgement,true);
  const read={noticeId,revision:notice.revision,institutionId:a.institutionId,action:'read'};
  const ack={...read,action:'acknowledge'};
  await request('notices/receipt',other,ack,403);
  await request('notices/receipt',owner,ack,404);
  const first=await request('notices/receipt',parent,read);
  assert.equal(first.receipt.acknowledgedAt,null);
  const confirmed=await request('notices/receipt',parent,ack);
  assert.ok(confirmed.receipt.acknowledgedAt);
  assert.equal(first.receipt.readAt,confirmed.receipt.readAt);
  assert.deepEqual(await request('notices/receipt',parent,ack),confirmed);
  assert.deepEqual((await request('notices',owner)).rows[0].engagement,{reads:1,acknowledged:1});
  const edited={...draft,noticeId,title:'Changed announcement',status:'PUBLISHED'};
  await request('notices/upsert',owner,edited);
  await request('notices/receipt',parent,ack,404);
  const current=(await request('notices',parent)).rows[0];
  assert.equal(current.acknowledgedAt,null);
  const {activeProfile}=await request('auth/me/bootstrap',parent);
  const student=randomUUID();
  await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
    VALUES($1,$2,$3,'OFFLINE1','Example','Example Student')`,[student,a.institutionId,a.campusId]);
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9000000013')",[student]);
  const download='sync-telemetry/download';
  const selection={...a,role:'PARENT',profileId:activeProfile.profileId,ward:student,attendance:[],workspace:[],calendar:[]};
  const result=await request(download,parent,selection);
  const details=result.feeds.attendance.changed[0];
  const readSchool='sync-telemetry/school';
  const primary={profileId:activeProfile.profileId,institutionId:a.institutionId,known:[]};
  const linked={profileId:randomUUID(),institutionId:b.institutionId,known:[]};
  await request(readSchool,parent,linked,403);
  await db.query(`INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default)
    SELECT $1,account_id,$2,$3,'Second school','PARENT',false FROM auth_profiles WHERE id=$4`,
    [linked.profileId,b.institutionId,b.campusId,primary.profileId]);
  await db.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code='PARENT'`,[linked.profileId]);
  const otherChild=randomUUID();
  await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
    VALUES($1,$2,$3,'OFFLINE2','Second','Second child')`,[otherChild,b.institutionId,b.campusId]);
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9000000013')",[otherChild]);
  const secondary=await request(readSchool,parent,linked);
  assert.deepEqual(secondary.groups.map((g:any)=>g.id),[otherChild]);
  const deviceHash=createHash('sha256').update(randomUUID()).digest('hex');
  await db.query(`UPDATE auth_sessions SET installation_hash=$1,mobile_platform='Android'
    WHERE access_token_hash=$2 AND active_profile_id=$3`,
    [deviceHash,createHash('sha256').update(parent).digest('hex'),primary.profileId]);
  assert.ok((await request(readSchool,parent,linked)).offlineDays>=1);
  const alertId=randomUUID(),unrelated=randomUUID();
  for(const [threadId,child] of [[alertId,otherChild],[unrelated,student]]){
    await db.query(`INSERT INTO communication_threads(id,institution_id,campus_id,thread_type,target_scope,title,meta_json)
      VALUES($1,$2,$3,'DIRECT','PROFILE','Test alert',jsonb_build_object('studentId',$4::text))`,[threadId,b.institutionId,b.campusId,child]);
    await db.query('INSERT INTO communication_thread_participants(thread_id,profile_id,is_active) VALUES($1,$2,true)',[threadId,linked.profileId]);
    await db.query('INSERT INTO communication_inbox(institution_id,profile_id,thread_id,unread_count) VALUES($1,$2,$3,1)',[b.institutionId,linked.profileId,threadId]);
  }
  const extended=await request(readSchool,parent,{...linked,extended:true,interactive:true,familyRecords:true});
  assert.deepEqual(extended.groups.map((g:any)=>[g.id,g.campusId]),[[otherChild,b.campusId]]);
  const projection=extended.groups[0];
  assert.deepEqual(projection.feeds.alerts.order,[alertId]);
  await request(readSchool,parent,{...linked,extended:true,interactive:true,
    history:{studentId:student,campusId:b.campusId,room:'unrelated'}},403);
  assert.ok(projection.feeds.leaves.changed.some((row:any)=>row.id==='student'));
  const revisions=(rows:any)=>rows.changed.map(({id,revision}:any)=>({id,revision}));
  const familyFeeds=['fees','library','exams'].filter(name=>projection.feeds[name]);
  for(const name of familyFeeds)assert(!/admission|borrower|studentId|checkout|remarks|marks"/.test(JSON.stringify(projection.feeds[name])));
  const repeated=await request(readSchool,parent,{...linked,extended:true,interactive:true,familyRecords:true,known:[{
    ...Object.fromEntries(familyFeeds.map(name=>[name,revisions(projection.feeds[name])])),
    id:otherChild,campusId:b.campusId,homework:[],attendance:[],leaves:revisions(projection.feeds.leaves),alerts:revisions(projection.feeds.alerts)
  }]});
  assert.deepEqual(repeated.groups[0].feeds.leaves.changed,[]);
  assert.deepEqual(repeated.groups[0].feeds.alerts.changed,[]);
  for(const name of familyFeeds)assert.deepEqual(repeated.groups[0].feeds[name].changed,[]);
  assert.deepEqual(repeated.groups[0].feeds.leaves.order,projection.feeds.leaves.order);
  const opId=randomUUID();
  const secondaryLeave={requestId:opId,op:'leave',studentId:otherChild,campusId:b.campusId,
    recorded:Date.now(),fromDate:'2027-02-10',toDate:'2027-02-10',reason:'Appointment'};
  const envelope={requestId:opId,institutionId:a.institutionId,profileId:primary.profileId,
    workspace:{profileId:linked.profileId,institutionId:b.institutionId,role:'PARENT',studentId:otherChild,campusId:b.campusId},
    items:[secondaryLeave]};
  const replay=(body:object,status=200)=>request('sync-telemetry/workflows',parent,body,status);
  const visitingTeacher=randomUUID();
  await db.query(`INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default)
    SELECT $1,account_id,$2,$3,'Visiting teacher','STAFF',false FROM auth_profiles WHERE id=$4`,
    [visitingTeacher,b.institutionId,b.campusId,primary.profileId]);
  await db.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code='TEACHER'`,[visitingTeacher]);
  const draftId=randomUUID();
  const draftItem={op:'privateDraft',kind:'homework',action:'save',campusId:b.campusId,requestId:draftId,
    recorded:Date.now(),revision:randomUUID(),expected:null,fields:{hwModalTitleField:'Private recovery'}};
  const backup={...envelope,requestId:draftId,workspace:{institutionId:b.institutionId,profileId:visitingTeacher,
    campusId:b.campusId,role:'TEACHER'},items:[draftItem]};
  await replay(backup);
  await replay(backup);
  assert.equal((await db.query('SELECT profile_id FROM private_school_drafts WHERE institution_id=$1 AND revision=$2',
    [b.institutionId,draftItem.revision])).rows[0]?.profile_id,visitingTeacher);
  await replay({...backup,items:[{...draftItem,fields:{other:'changed'}}]},409);
  await replay({...backup,workspace:envelope.workspace},403);
  await replay({...backup,workspace:{...backup.workspace,campusId:a.campusId}},403);
  const staleId=randomUUID();
  await replay({...backup,requestId:staleId,items:[{...draftItem,requestId:staleId,revision:randomUUID()}]},409);
  const clearId=randomUUID();
  const clearDraft={...backup,requestId:clearId,items:[{...draftItem,requestId:clearId,action:'clear',
    revision:undefined,fields:undefined,expected:draftItem.revision}]};
  await replay(clearDraft);
  await replay(backup);
  assert.equal((await db.query('SELECT FROM private_school_drafts WHERE institution_id=$1 AND profile_id=$2',
    [b.institutionId,visitingTeacher])).rowCount,0);
  const receiptId=randomUUID();
  const seen={op:'alertRead',campusId:b.campusId,studentId:otherChild,requestId:receiptId,recorded:Date.now(),
    items:[alertId,unrelated].map(threadId=>({threadId,messageId:null}))};
  await replay({...envelope,requestId:receiptId,items:[{...seen,studentId:student}]},403);
  await replay({...envelope,requestId:receiptId,items:[seen]});
  const unread=await db.query('SELECT thread_id FROM communication_inbox WHERE institution_id=$1 AND profile_id=$2 AND unread_count>0',[b.institutionId,linked.profileId]);
  assert.deepEqual(unread.rows.map(r=>r.thread_id),[unrelated]);
  if(projection.feeds.landing){
    const editId=randomUUID(),model=projection.feeds.landing.changed[0].model;
    const change={requestId:editId,op:'dashboardLayout',studentId:otherChild,campusId:b.campusId,
      recorded:Date.now(),revision:model.revision,layout:null};
    const edit={...envelope,requestId:editId,items:[change]};
    await replay({...edit,items:[{...change,studentId:student}]},403);
    await replay(edit);
    await replay(edit);
    await replay({...edit,items:[{...change,revision:'changed'}]},409);
  }
  await replay({...envelope,items:[{op:'publishWork',requestId:opId,campusId:b.campusId,recorded:Date.now(),
    assignment:{title:'Denied assignment',sectionId:randomUUID(),courseId:randomUUID(),dueAt:null}}]},403);
  await replay({...envelope,items:[{op:'circular',requestId:opId,campusId:b.campusId,recorded:Date.now(),
    action:'ack',revision:1,choices:[],circularId:randomUUID(),studentId:student}]},403);
  await replay({...envelope,items:[{...secondaryLeave,studentId:student}]},403);
  await replay({...envelope,workspace:{...envelope.workspace,campusId:a.campusId}},403);
  await replay({...envelope,workspace:{...envelope.workspace,role:'TEACHER'}},403);
  const concurrentId=randomUUID();
  const concurrentItem={...draftItem,requestId:concurrentId,revision:randomUUID()};
  const concurrent={...backup,requestId:concurrentId,items:[concurrentItem]};
  for(let attempt=0;attempt<2;attempt++) await Promise.all([replay(envelope),replay(concurrent)]);
  assert.deepEqual((await db.query('SELECT profile_id FROM private_school_drafts WHERE institution_id=$1 AND revision=$2',
    [b.institutionId,concurrentItem.revision])).rows,[{profile_id:visitingTeacher}]);
  await replay({...envelope,items:[{...secondaryLeave,reason:'Changed'}]},409);
  await db.query('UPDATE mobile_installations SET revoked_at=now() WHERE installation_hash=$1 AND institution_id=$2',
    [deviceHash,b.institutionId]);
  await request(readSchool,parent,linked,403);
  await replay(envelope,403);
  await replay(backup,403);
  await request(readSchool,parent,{...linked,extended:true},403);
  await db.query('UPDATE mobile_installations SET revoked_at=NULL WHERE installation_hash=$1 AND institution_id=$2',
    [deviceHash,b.institutionId]);
  assert.equal((await request('auth/me/bootstrap',parent)).activeProfile.profileId,primary.profileId);
  await request(readSchool,other,linked,403);
  await db.query('UPDATE auth_profiles SET is_active=false WHERE id=$1',[linked.profileId]);
  await request(readSchool,parent,linked,403);
  assert.equal(details.title,'Example Student');
  assert(!JSON.stringify(result).includes('9000000013'));
  const same=await request(download,parent,{...selection,attendance:[{id:details.id,revision:details.revision}]});
  assert.deepEqual(same.feeds.attendance,{order:['student'],changed:[]});
  await request(download,parent,{...selection,role:'DRIVER'},403);
  await request(download,parent,{...selection,...b},403);
  await request(download,parent,{...selection,ward:randomUUID()},403);
  const workflows='sync-telemetry/workflows';
  const leave={op:'leave',requestId:randomUUID(),campusId:a.campusId,studentId:student,recorded:Date.now(),
    fromDate:'2027-02-03',toDate:'2027-02-05',reason:'Family trip'};
  const submit=(item:typeof leave,status=200)=>request(workflows,parent,{institutionId:a.institutionId,
    profileId:activeProfile.profileId,role:'PARENT',requestId:randomUUID(),items:[item]},status);
  await Promise.all([submit(leave),submit(leave)]);
  await submit({...leave,reason:'Changed'},409);
  await submit({...leave,requestId:randomUUID(),fromDate:leave.toDate},409);
  await submit({...leave,campusId:b.campusId},409);
  await submit({...leave,studentId:randomUUID()},409);
  const circular=(await db.query(`INSERT INTO circulars(institution_id,campus_id,circular_code,title,status)
    VALUES($1,$2,'MVP-C','Reading day','PUBLISHED') RETURNING id`,[a.institutionId,a.campusId])).rows[0].id;
  const feeds=async()=>(await request(download,parent,{...selection,circulars:[],leaves:[]})).feeds;
  assert(!(await feeds()).circulars.order.includes(circular));
  await db.query("INSERT INTO circular_audience(circular_id,audience_type,role_code) VALUES($1,'ROLE','PARENT')",[circular]);
  const downloaded=await feeds();
  assert(downloaded.circulars.order.includes(circular));
  assert.equal(downloaded.leaves.order.length,2);
  assert.equal(downloaded.leaves.changed[0].campusId,a.campusId);
  assert(!JSON.stringify(downloaded.leaves).includes(leave.reason));
  await db.query("UPDATE circulars SET status='ARCHIVED' WHERE id=$1 AND institution_id=$2",[circular,a.institutionId]);
  assert(!(await feeds()).circulars.order.includes(circular));
  console.log('Family leave replay, overlap, ownership and circular audience checks passed');
  const support={institutionId:a.institutionId,profileId:activeProfile.profileId,role:'PARENT',requestId:randomUUID(),
    items:[{op:'ticket',requestId:randomUUID(),campusId:a.campusId,studentId:student,recorded:Date.now(),
      title:'Bus question',message:'Confirm route',priority:'Normal',department:'Transport'}]};
  await request(workflows,parent,support);
  await request(workflows,parent,support);
  assert.equal((await db.query('SELECT id FROM support_cases WHERE institution_id=$1 AND campus_id=$2 AND student=$3',
    [a.institutionId,a.campusId,student])).rowCount,1);
  const mine={...a,studentId:student};
  const [ownTicket]=(await request('support/list',parent,mine)).tickets;
  assert.equal((await request('support/detail',parent,{...mine,id:ownTicket.id})).ticket.title,'Bus question');
  const peer=await login(a,'PARENT','9000000018');
  const peerStudent=randomUUID(),siblingCampus=randomUUID(),siblingStudent=randomUUID();
  await db.query("INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,'OTHER','Other')",[siblingCampus,a.institutionId]);
  for(const [id,campus,mobile] of [[peerStudent,a.campusId,'9000000018'],[siblingStudent,siblingCampus,'9000000013']]){
    await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
      VALUES($1,$2,$3,$4,'Fixture','Fixture Student')`,[id,a.institutionId,campus,randomUUID().slice(0,10)]);
    await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER',$2)",[id,mobile]);
  }
  assert.deepEqual((await request('support/options',parent,{...a,studentId:siblingStudent})).campuses,[]);
  assert.deepEqual((await request(readSchool,parent,primary)).groups.map((g:any)=>g.id),[student]);
  assert.deepEqual((await request('support/list',peer,{...a,studentId:peerStudent})).tickets,[]);
  for(const op of ['detail','reply','escalate','rate','resolve','claim','route','reopen']){
    const payload={...mine,id:ownTicket.id,revision:ownTicket.revision,message:'Fixture reply',rating:5,department:'General'};
    await request('support/'+op,peer,{...payload,studentId:peerStudent},403);
    await request('support/'+op,peer,payload,403);
    await request('support/'+op,other,{...payload,...b},403);
  }
  assert.equal((await request('support/detail',parent,{...mine,id:ownTicket.id})).ticket.revision,ownTicket.revision);
  await request(workflows,parent,{...support,items:[{...support.items[0],requestId:randomUUID(),studentId:randomUUID()}]},409);
  await db.query("DELETE FROM student_parents WHERE student_id=$1",[student]);
  await request('support/detail',parent,{...mine,id:ownTicket.id},403);
  await request(workflows,parent,{...support,items:[{...support.items[0],requestId:randomUUID()}]},409);
  await request(download,parent,selection,403);
  assert.deepEqual((await request(readSchool,parent,primary)).groups,[]);
  console.log('Offline student projection, revisions, role, school and revoked family link passed');
  const batch={...a,profileId:activeProfile.profileId,role:'PARENT',requestId:randomUUID(),
    items:[{op:'notice',action:'acknowledge',noticeId,revision:current.revision,campusId:a.campusId,
      requestId:randomUUID(),recorded:Date.now()}]};
  const {campusId,...offline}=batch;
  const repair={op:'repair',campusId,title:'Light fixture',location:'Room 105',priority:'Normal',
    details:'Light not working',requestId:randomUUID(),recorded:Date.now()};
  await request('sync-telemetry/workflows',parent,{...offline,items:[repair]},403);
  const admin=(await request('auth/me/bootstrap',owner)).activeProfile;
  const work={...offline,profileId:admin.profileId,role:admin.roleCode,items:[repair]};
  const round=randomUUID();
  await db.query('INSERT INTO asset_rounds(institution_id,campus_id,id,label,opened_by,inventory) VALUES($1,$2,$3,$4,$5,false)',
    [a.institutionId,campusId,round,'Verification',admin.profileId]);
  await db.query(`INSERT INTO asset_checks(institution_id,campus_id,round_id,kind,code,name,expected)
    VALUES($1,$2,$3,'Asset','ABC','Desk',1)`,[a.institutionId,campusId,round]);
  const observation={op:'observe',recorded:Date.now(),campusId,requestId:randomUUID(),
    entry:{id:round,kind:'Asset',code:'ABC',condition:'Found',actual:1,note:''}};
  const requirement={op:'compliance',recorded:Date.now(),campusId,requestId:randomUUID(),kind:'Inspection',
    title:'Campus inspection',owner:admin.profileId,authority:'Board',due:'2028-04-01',notes:'Prepare'};
  const submissions={...work,items:[observation,requirement]};
  await request(workflows,owner,submissions);
  await request(workflows,owner,submissions);
  const {rows:records}=await db.query('SELECT id,revision FROM governance_items WHERE institution_id=$1 AND campus_id=$2',
    [a.institutionId,campusId]);
  assert.equal(records.length,1);
  const amend={op:'amend',recorded:Date.now(),campusId,requestId:randomUUID(),...records[0],owner:admin.profileId,
    due:'2028-05-01',notes:'New findings',action:'Findings'};
  await request(workflows,owner,{...work,items:[amend]});
  const conflicts=await request(workflows,owner,{...work,items:[observation,amend].map(i=>({...i,requestId:randomUUID()}))},409);
  assert.equal(conflicts.review.length,2);
  const quality=(item:object)=>({...work,items:[{campusId,recorded:Date.now(),requestId:randomUUID(),...item}]});
  const create=quality({op:'cycle',name:'School review',framework:'Local',deadline:'2028-05-01'});
  await request(workflows,parent,{...create,role:'PARENT',profileId:activeProfile.profileId},403);
  await request(workflows,other,create,403);
  await request(workflows,owner,create);
  await request(workflows,owner,create);
  const scopeKeys=[a.institutionId,campusId];
  const cycles=await db.query('SELECT id,revision FROM quality_cycles WHERE institution_id=$1 AND campus_id=$2',scopeKeys);
  assert.equal(cycles.rowCount,1);
  await request(workflows,owner,quality({op:'indicator',...cycles.rows[0],domain:'Learning',name:'Reading',
    owner:admin.profileId,weight:100,target:80}));
  const indicators=await db.query(`SELECT q.id,q.revision,i.id AS indicator FROM quality_cycles q JOIN quality_indicators i
    ON i.cycle_id=q.id AND i.institution_id=q.institution_id AND i.campus_id=q.campus_id
    WHERE q.institution_id=$1 AND q.campus_id=$2`,scopeKeys);
  assert.equal(indicators.rowCount,1);
  const assessment={op:'assessment',...indicators.rows[0],score:70,notes:'Reading sample',improvement:'Practice',due:'2028-04-01'};
  await request(workflows,owner,quality(assessment));
  await request(workflows,owner,quality(assessment),409);
  assert.equal((await db.query('SELECT id FROM quality_reviews WHERE institution_id=$1 AND campus_id=$2',scopeKeys)).rowCount,1);
  await request('sync-telemetry/workflows',owner,work);
  await request('sync-telemetry/workflows',owner,work);
  assert.equal((await db.query('SELECT id FROM facility_orders WHERE institution_id=$1 AND campus_id=$2',
    [a.institutionId,campusId])).rowCount,1);
  await request('sync-telemetry/workflows',owner,{...work,items:[{...repair,title:'Changed'}]},409);
  await request('sync-telemetry/workflows',owner,{...work,items:[{...repair,campusId:b.campusId}]},409);
  await request('sync-telemetry/workflows',other,work,403);
  await request('sync-telemetry/workflows',parent,offline);
  await request('sync-telemetry/workflows',parent,offline);
  assert.deepEqual((await request('notices',owner)).rows[0].engagement,{reads:1,acknowledged:1});
  assert.equal((await request('notices',other)).total,0);
  await request(detail,other,undefined,404);
  await request(detail+'?institutionId='+a.institutionId,other,undefined,403);
  await request('notices/archive',other,{institutionId:a.institutionId,noticeId},403);
  assert.equal((await request(detail,parent)).row.status,'PUBLISHED');
  const attachment=await db.query(`INSERT INTO circular_attachments(circular_id,file_name,file_url)
    VALUES($1,'Remote file','https://example.invalid/private.png') RETURNING id`,[noticeId]);
  const latest=(await request('notices',parent)).rows[0];
  assert.notEqual(latest.revision,current.revision);
  const stale=await request('sync-telemetry/workflows',parent,offline,409);
  assert.equal(stale.reasons[offline.items[0].requestId],'changed');
  const preview=await request(download,parent,{...a,role:'PARENT',profileId:activeProfile.profileId,images:true,notices:[]});
  assert.equal(preview.feeds.notices.changed[0].hasAttachments,true);
  assert(!JSON.stringify(preview).includes('example.invalid'));
  await db.query('DELETE FROM circular_attachments WHERE id=$1 AND circular_id=$2',[attachment.rows[0].id,noticeId]);
  const removed=(await request('notices',parent)).rows[0];
  assert.notEqual(removed.revision,latest.revision);
  const here=process.cwd();
  try{
    // Keep uploaded files inside the disposable release fixture.
    process.chdir(fixture);
    const mediaRequest={...a,role:'PARENT',profileId:activeProfile.profileId,images:true,media:true,notices:[]};
    const bundle:string[]=[];
    for(const [suffix,type,header] of [['mp3','audio/mpeg','ID3'],['mp4','video/mp4','\0\0\0\x0cftypisom'],['pdf','application/pdf','%PDF-1.4']]){
      const fileDataUrl='data:'+type+';base64,'+Buffer.concat([Buffer.from(header),Buffer.alloc(410000),Buffer.from('%%EOF')]).toString('base64');
      await request(detail+'/attachments',owner,{institutionId:a.institutionId,
        fileName:'fixture.'+suffix,mimeType:type,fileDataUrl});
      bundle.push(fileDataUrl);
      const result=await request(download,parent,{...mediaRequest,multiple:true});
      const [{id,revision,media}]=result.feeds.notices.changed;
      assert.ok(JSON.stringify(media)===JSON.stringify(bundle.length===1?fileDataUrl:bundle),'Missing authorized '+type);
      if(bundle.length>1)assert.equal((await request(download,parent,mediaRequest)).feeds.notices.changed[0].media,undefined);
      assert(!JSON.stringify(result).includes('/uploads/'));
      await request(download,other,mediaRequest,403);
      const unchanged=await request(download,parent,{...mediaRequest,multiple:true,notices:[{id,revision}]});
      assert.deepEqual(unchanged.feeds.notices.changed,[]);
    }
  }finally{process.chdir(here);}
  await request('notices/upsert',owner,{...edited,visibleUntil:'2020-01-01T00:00:00Z'});
  await request('notices/receipt',parent,{...ack,revision:removed.revision},404);
  assert.equal((await request('notices',parent)).total,0);
  await request('notices/archive',owner,{institutionId:a.institutionId,noticeId});
  assert.equal((await request('notices',parent)).total,0);
  await request('auth/logout',parent,{});
  await request('notices',parent,undefined,401);
  const ceo=await login(await school('E2E_PLATFORM'),'COMPANY_CEO','9000000014');
  const executive=await resolveTenantAccessFromToken({token:ceo});
  assert.ok(executive.ok);
  const actor=executive.access;
  const campus=actor.campusId!;
  const companyScope={profileId:actor.profileId,institutionId:actor.tenantId,campusId:campus,role:actor.roleCode};
  await request(download,ceo,{...companyScope,workspace:[],attendance:[]},403);
  const overview=await request(download,ceo,{...companyScope,workspace:[]});
  assert.deepEqual(Object.keys(overview.feeds),['workspace']);
  assert.deepEqual(await publishedEvents(db,actor.tenantId,campus,'2026-12-24'),[]);
  for(const roleCode of ['SECURITY','TECHNICIAN','STORE_MANAGER'])
    assert.equal(await dutyCount(db,{...actor,roleCode},campus),0);
  for(const roleCode of ['DRIVER','ATTENDANT','HOSTEL_WARDEN'])
    assert.deepEqual(await assignmentsForDuty(db,{...actor,roleCode},campus),[]);
  const pilot=await school('PILOT_A'),second=await school('PILOT_B');
  await db.query("UPDATE institutions SET launch_state='ONBOARDING' WHERE id IN ($1,$2)",[pilot.institutionId,second.institutionId]);
  const path='onboarding/schools/'+pilot.institutionId+'/readiness';
  await request(path,owner,undefined,403);
  const {school:before}=await request(path,ceo);
  const offlineChecks=before.pilot.items.filter((i:any)=>i.key.startsWith('offline'));
  assert.equal(offlineChecks.length,8);
  assert.ok(offlineChecks.every((i:any)=>!i.reference));
  assert.ok(before.checks.find((c:any)=>c.label.includes('No known demo')).done);
  await db.query('UPDATE institutions SET fixture_data=true WHERE id=$1',[second.institutionId]);
  const contaminated=await request(path,ceo);
  assert.equal(contaminated.school.checks.find((c:any)=>c.label.includes('No known demo')).done,false);
  await db.query('UPDATE institutions SET fixture_data=false WHERE id=$1',[second.institutionId]);
  const change={action:'ACCEPT',item:'android',reference:'QA-123',release:before.pilot.release,version:before.version};
  await request(path,ceo,{...change,release:'other'},409);
  await request(path,ceo,{...change,reference:'private note'},400);
  const {school:after}=await request(path,ceo,change);
  assert.ok(after.pilot.items.some((i:any)=>i.reference==='QA-123'));
  await request(path,ceo,change,409);
  await request(path,ceo,{action:'LAUNCH',version:after.version,release:change.release},409);
  const otherPilot=await request(path.replace(pilot.institutionId,second.institutionId),ceo);
  assert.ok(otherPilot.school.pilot.items.every((i:any)=>!i.reference));
  const revoked=await request(path,ceo,{...change,version:after.version,reference:null});
  assert.ok(revoked.school.pilot.items.every((i:any)=>!i.reference));
  const evidence={...change,item:'offlineRecovery',version:revoked.school.version};
  const signed=await request(path,ceo,evidence);
  assert.equal(signed.school.pilot.items.find((i:any)=>i.key===evidence.item).reference,evidence.reference);
  await request(path,ceo,{...evidence,version:signed.school.version,reference:null});
  console.log('Pilot approval, stale build/version, launch blocking and isolation passed');
  await roleMatrix(pilot.institutionId);
  console.log('Gateway authentication, notice lifecycle, role and tenant isolation, logout passed');
}finally{
  server.close();
  stopInboxSignals();
  await db.end();
}
