import { randomUUID } from 'node:crypto';
import { saveRegister } from '../src/repositories/attendance-register.js';
import { privateDraft } from '../src/repositories/private-drafts.js';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { accept, enabled, issue, revoke, selected } from '../src/repositories/invitations.js';
import { SetupConflict } from '../src/repositories/onboarding.js';
import { saveContract } from '../src/repositories/licenses.js';
import { takeDelivery,finishDelivery } from '../src/repositories/invitation-delivery.js';
import { saveRates, generate, reserve, reconcile } from '../src/repositories/billing.js';
import { readPlan, savePlan, syncCalendar } from '../src/services/timetable.js';
import { execute, type Command } from '../src/services/exams.js';
import { execute as enroll } from '../src/services/enrollment.js';
import { feeAction } from '../src/services/manual-fees.js';
import { circulate } from '../src/services/library.js';
import { execute as transport } from '../src/services/transport.js';
import { AccessDenied } from '../src/services/timetable.js';
import { emptySchedule } from '../src/services/schedule-rules.js';
import * as schedules from '../src/repositories/timetable.js';
import { db } from '../src/db.js';
import { env } from '../src/config.js';
import { template,readWorkbook,ImportError } from '../src/services/import-workbook.js';
import { processRows } from '../src/services/people-import.js';
import { provision } from '../src/repositories/onboarding.js';
import { schoolSchema,starters } from '../src/services/onboarding.js';

const client = await db.connect();
try {
  env.STUDENT_PII_SECRET = randomUUID();
  await client.query('BEGIN');
  for (const file of ['083_tenant_routing','084_institution_onboarding','085_institution_readiness','086_people_import','087_user_invitations','088_institution_licenses','089_subscription_billing','090_academic_timetable','091_exams','092_company_ceo_permissions','093_student_lifecycle','094_manual_fees','095_fee_reviews','096_library','097_library_reading','098_transport']) {
    const migration = await readFile('sql/migrations/'+file+'.sql','utf8');
    await client.query(migration);
    await client.query(migration);
  }
  const actor = (await client.query('SELECT account_id AS "accountId",id AS "profileId" FROM auth_profiles LIMIT 1')).rows[0];
  const requestId = randomUUID();
  const school = schoolSchema.parse({requestId,name:requestId,shortName:'Test',address:'Test',city:'Test',
    state:'Test',pin:'500001',adminName:'Admin',mobile:'9995552221',template:'PRIMARY',startDate:'2026-04-01',endDate:'2027-03-31'});
  const {job} = await provision(client,actor,school,starters[1],requestId.slice(0,8),null,randomUUID());
  const campusId = (await client.query('SELECT campus_id FROM onboarding_jobs WHERE id=$1',[requestId])).rows[0].campus_id;
  for (const kind of ['staff','students'] as const) {
    const scope = {...actor,campusId,institutionId:job.institutionId,kind};
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(await template(kind),'base64'));
    const sheet = book.worksheets[0];
    const sample = kind==='staff'?['STF01','Example','Test','9123456780','TEACHING','PERMANENT']:
      ['A01','Example','Test','Class 1','A','01','Test Father','9123456780','Test Mother','9123456781'];
    sheet.getRow(2).values = sample;
    if (kind==='students') sheet.getRow(3).values = sample.map((v,i)=>i===0?'A02':i===5?'02':v);
    const serialized = Buffer.from(await book.xlsx.writeBuffer()).toString('base64');
    const read = ()=>readWorkbook(kind,serialized);
    const preview = await processRows(client,scope,await read());
    assert.ok(preview.jobId);
    assert.ok(!JSON.stringify(preview).includes('9123456780'));
    const tampered = await read();
    tampered[0].values[1] = 'Different';
    await assert.rejects(processRows(client,scope,tampered,preview.jobId),ImportError);
    await assert.rejects(processRows(client,{...scope,campusId:randomUUID()},await read(),preview.jobId),ImportError);
    assert.ok((await processRows(client,scope,await read(),preview.jobId)).completed);
    assert.ok((await processRows(client,scope,await read(),preview.jobId)).completed);
    assert.ok((await processRows(client,scope,await read())).invalid);
  }
  const check = await client.query(`SELECT count(*)::int AS total FROM student_parents sp
    JOIN students s ON s.id=sp.student_id WHERE s.institution_id=$1 AND s.campus_id=$2 AND
    sp.mobile_lookup=contact_index('9123456780') AND sp.mobile_number='******6780'
    AND pgp_sym_decrypt(sp.imported_mobile,$3)='9123456780'`,[job.institutionId,campusId,env.STUDENT_PII_SECRET]);
  assert.equal(check.rows[0].total,2);
  const scope = {institutionId:job.institutionId,campusId};
  assert.equal(await enabled(client,scope,false),true);
  assert.equal(await enabled(client,scope,true),false);
  const ids = (await client.query(`SELECT DISTINCT ON (role_code) source_id FROM school_invite_contacts
    WHERE institution_id=$1 AND campus_id=$2 AND lookup=contact_index('9123456780') ORDER BY role_code,source_id`,
    [scope.institutionId,campusId])).rows.map(r=>r.source_id);
  const contacts = await selected(client,scope,false,ids);
  assert.equal(contacts.length,2);
  const queueToken=randomUUID();
  await issue(client,scope,actor,contacts[0],randomUUID(),'SMS',JSON.stringify({token:queueToken,id:contacts[0].source_id}));
  const queued=await takeDelivery(client,scope.institutionId);
  assert.ok(queued);
  assert.equal(queued.destination,'9123456780');
  assert.equal(queued.token,queueToken);
  await finishDelivery(client,queued.id,queued.school,false);
  assert.equal(await takeDelivery(client,scope.institutionId),undefined);
  await finishDelivery(client,queued.id,queued.school,true);
  const delivered=await client.query('SELECT delivery IS NULL AND sent_at IS NOT NULL AS done FROM user_invitations WHERE id=$1 AND institution_id=$2',[queued.id,queued.school]);
  assert.equal(delivered.rows[0].done,true);
  const password = randomUUID();
  const phone = '9123456780';
  for (const [index,contact] of contacts.entries()) {
    const old = randomUUID(), next = randomUUID();
    await issue(client,scope,actor,contact,old,'MANUAL',null);
    const pending = (await selected(client,scope,false,[contact.source_id]))[0];
    assert.equal(pending.status,'Pending');
    await revoke(client,scope,actor,pending.invitation_id);
    await assert.rejects(accept(client,old,phone,password,!!index),SetupConflict);
    await issue(client,scope,actor,contact,old,'MANUAL',null);
    await issue(client,scope,actor,contact,next,'MANUAL',null);
    await assert.rejects(accept(client,old,phone,password,!!index),SetupConflict);
    await assert.rejects(accept(client,next,'9123456781',password,!!index),SetupConflict);
    if (index) await assert.rejects(accept(client,next,phone,'not-the-password',true),SetupConflict);
    await accept(client,next,phone,password,!!index);
    await assert.rejects(accept(client,next,phone,password,true),SetupConflict);
  }
  const profiles = await client.query(`SELECT count(distinct p.account_id)::int AS accounts,
    array_agg(p.profile_type ORDER BY p.profile_type) AS types FROM auth_profiles p
    WHERE p.institution_id=$1 AND p.campus_id=$2`,[scope.institutionId,campusId]);
  assert.deepEqual(profiles.rows[0],{accounts:1,types:['PARENT','STAFF']});
  const yearId=(await client.query('SELECT id FROM institution_academic_years WHERE institution_id=$1',[scope.institutionId])).rows[0].id;
  const term={...scope,yearId};
  const refs=await schedules.references(client,term);
  const draft=emptySchedule();
  draft.slots.push({id:randomUUID(),kind:'Lesson',start:'09:00',end:'09:45',period:1,room:'Lab',
    teacher:refs.teachers[0].id,section:refs.sections[0].id,subject:refs.subjects[0].id,day:1});
  const input={...term,manage:true,version:0,plan:draft,notify:false};
  assert.equal(await savePlan(client,actor,input,false),1);
  assert.equal((await schedules.load(client,term)).published,null);
  assert.equal((await syncCalendar(term,0,client)).publishedVersion,null);
  await assert.rejects(savePlan(client,actor,input,true),SetupConflict);
  assert.equal(await savePlan(client,actor,{...input,version:1},true),2);
  assert.deepEqual((await schedules.load(client,term)).published,draft);
  assert.deepEqual(await syncCalendar(term,2,client),{mode:'unchanged',publishedVersion:2});
  assert.deepEqual(await syncCalendar(term,1,client),{mode:'reset',publishedVersion:2,workingDays:draft.days,events:[]});
  assert.equal((await syncCalendar({...term,institutionId:randomUUID()},2,client)).publishedVersion,null);
  await assert.rejects(schedules.load(client,{...term,institutionId:randomUUID()}),SetupConflict);
  const account=(await client.query('SELECT account_id FROM auth_profiles WHERE institution_id=$1 AND campus_id=$2',[scope.institutionId,campusId])).rows[0];
  const parent={...actor,permissions:['timetable.view','homework.view'],disabledFeatures:new Set<string>(),allowedCampusIds:[campusId],accountId:account.account_id,roleCode:'PARENT'};
  assert.equal((await schedules.personal(client,term,parent)).sections.size,1);
  assert.equal((await schedules.personal(client,term,parent,randomUUID())).sections.size,0);
  const family={...parent,tenantId:term.institutionId};
  assert.equal((await schedules.wards(term.institutionId,family,client)).length,2);
  assert.equal((await schedules.options(term.institutionId,parent,undefined,client)).campuses[0].id,campusId);
  const monday='2026-04-06';
  for (const roleCode of ['PARENT','TEACHER']) {
    const week=await readPlan(term,{...parent,roleCode},false,monday,undefined,client);
    assert.equal(week.days?.[0].slots.length,1,roleCode);
    assert.equal(week.plan,undefined);
  }
  assert.equal((await readPlan(term,parent,false,monday,randomUUID(),client)).days?.[0].slots.length,0);
  assert.equal((await readPlan(term,actor,true,monday,undefined,client)).history?.[0].version,2);
  const admin={...family,accountId:actor.accountId,roleCode:'PRINCIPAL',permissions:['exams.manage','exams.report']};
  const teacher={...family,roleCode:'TEACHER',permissions:['exams.marks.entry']};
  const viewer={...family,permissions:['exams.view','exams.export']};
  const exam:Command={...term,mode:'manage',version:0,notify:false,definition:{
    name:'Semester one',term:'One',type:'Final',section:refs.sections[0].id,scale:[{min:0,grade:'C'},{min:80,grade:'A'}],
    papers:[{subject:refs.subjects[0].id,teacher:refs.teachers[0].id,component:'Theory',room:'Lab',
      date:monday,start:'09:00',end:'10:00',max:100,pass:35,weight:100}]}};
  exam.id=(await execute(client,admin,exam,'configure')).id;
  exam.version=1;
  assert.equal((await execute(client,admin,exam,'list')).items?.length,1);
  await execute(client,admin,exam,'schedule');
  await assert.rejects(execute(client,admin,exam,'schedule'),SetupConflict);
  const studentIds=(await schedules.wards(term.institutionId,family,client)).map(x=>x.studentId);
  await client.query('SAVEPOINT offline');
  await client.query(await readFile('sql/migrations/100_offline_workflows.sql','utf8'));
  const record={...term,sectionId:refs.sections[0].id,date:'2026-04-06',period:1,accountId:actor.accountId,
    staffId:null,notes:'',entries:[{studentId:studentIds[0],status:'PRESENT',inTime:'',outTime:'',remarks:''}],
    expectedVersion:'0',requestId:randomUUID()};
  const firstSave=await saveRegister(client,record);
  assert.equal(firstSave?.row.present_count,1);
  assert.equal((await saveRegister(client,record))?.replay,true);
  assert.equal(await saveRegister(client,{...record,requestId:randomUUID()}),null);
  assert.ok(await saveRegister(client,{...record,requestId:randomUUID(),expectedVersion:firstSave?.row.version}));
  const d={...scope,profileId:actor.profileId,kind:'message',action:'save',revision:randomUUID(),fields:{body:'Private'}} as const;
  const key=randomUUID();
  assert.ok((await privateDraft(client,d,actor.accountId,key)).ok);
  assert.ok((await privateDraft(client,d,actor.accountId,key)).ok);
  assert.equal((await privateDraft(client,{...d,revision:randomUUID()},actor.accountId,key)).ok,false);
  assert.deepEqual((await privateDraft(client,{...d,action:'read'},actor.accountId,key)).draft.fields,d.fields);
  assert.equal((await privateDraft(client,{...d,action:'read',profileId:randomUUID()},actor.accountId,key)).draft,null);
  await client.query('ROLLBACK TO offline');
  const view:Command={...exam,mode:'view',studentId:studentIds[0]};
  assert.equal((await execute(client,viewer,view,'detail')).card,undefined);
  const entry:Command={...exam,mode:'entry',version:2,paper:0,values:{[studentIds[0]]:85,[studentIds[1]]:'Absent'}};
  await assert.rejects(execute(client,teacher,entry,'publish'),AccessDenied);
  await assert.rejects(execute(client,{...teacher,accountId:randomUUID()},entry,'submit'),AccessDenied);
  await execute(client,teacher,entry,'submit');
  await execute(client,admin,{...exam,version:3,paper:0},'approve');
  const published=await execute(client,admin,{...exam,version:4,notify:true},'publish');
  assert.ok(published.targets?.length);
  assert.equal((await execute(client,viewer,view,'export')).card?.grade,'A');
  assert.equal((await execute(client,admin,{...exam,mode:'report'},'detail')).analytics?.passed,1);
  await assert.rejects(execute(client,viewer,{...view,studentId:randomUUID()},'detail'),AccessDenied);
  await assert.rejects(execute(client,admin,{...exam,institutionId:randomUUID()},'detail'),SetupConflict);
  await execute(client,teacher,{...entry,version:5,values:{[studentIds[0]]:75},reason:'Addition error'},'request');
  await execute(client,admin,{...exam,version:6,paper:0,reason:'Verified answer sheet'},'accept');
  assert.equal((await execute(client,viewer,view,'detail')).card,undefined);
  await execute(client,admin,{...exam,version:7,paper:0},'approve');
  await execute(client,admin,{...exam,version:8},'publish');
  assert.equal((await execute(client,viewer,view,'detail')).card?.grade,'C');
  await client.query('SAVEPOINT registrar');
  {
    const registrar={...admin,permissions:['admissions.manage','admissions.approve','students.promote','certificates.manage']};
    const run=(action:Parameters<typeof enroll>[3],data:object={},life=false)=>enroll(client,registrar,
      {...term,mode:life?'lifecycle':'admissions'},action,data);
    const section=refs.sections[0].id;
    const enquiry={section,first:'Example',last:'Third',parent:'Test Father',relation:'Father',mobile:'9123456780'};
    const application=await run('enquire',enquiry);
    await assert.rejects(run('enquire',enquiry),SetupConflict);
    await run('capacity',{section,seats:3});
    const id=application.id;
    assert.equal((await run('reserve',{id,version:1})).status,'Reserved');
    const waiting=await run('enquire',{...enquiry,last:'Fourth'});
    assert.equal((await run('reserve',{id:waiting.id,version:1})).status,'Waiting');
    assert.equal((await run('list',{search:'Third'})).items[0].parent,enquiry.parent);
    const proof={id,version:2,documents:'School records inspected',confirmed:true,mobile:enquiry.mobile};
    await assert.rejects(run('verify',{...proof,mobile:'9999999999'}),SetupConflict);
    await run('verify',proof);
    const approval={id,version:3,roll:'03',plan:'Standard'};
    const admitted=await run('approve',approval);
    await assert.rejects(run('approve',approval),SetupConflict);
    assert.equal((await schedules.wards(term.institutionId,family,client)).length,3);
    const row=(await run('list',{search:admitted.admission},true)).items[0];
    {
      const profileId=(await client.query(`SELECT id FROM auth_profiles WHERE institution_id=$1 AND campus_id=$2 AND profile_type='STAFF'`,
        [term.institutionId,campusId])).rows[0].id;
      await client.query(`INSERT INTO auth_profile_roles(profile_id,role_id) SELECT $1,id FROM roles WHERE role_code='DRIVER'`,[profileId]);
      const manager={...admin,permissions:['transport.manage']};
      const driver={...family,profileId,roleCode:'DRIVER',permissions:['transport.view','transport.operate']};
      const parent={...family,permissions:['transport.view']};
      const bus=(action:Parameters<typeof transport>[3],data:object,user=manager)=>transport(client,term,user,action,data);
      const expiry='2099-12-31';
      const documents={registration:expiry,insurance:expiry,fitness:expiry,pollution:expiry,permit:expiry};
      const vehicle=(await bus('vehicle',{registration:'TEST 1',seats:1,active:true,documents})).id;
      const route=(await bus('route',{vehicle,name:'Central',driver:profileId,licence:expiry,
        stops:[{name:'East',pickup:'08:00',drop:'16:00'}]})).id;
      const assignment={route,student:row.id,stop:'East',direction:'Both'};
      await bus('assign',assignment);
      await assert.rejects(bus('assign',{...assignment,student:studentIds[0]}),/seats/);
      const start={route,direction:'Pickup'};
      await assert.rejects(bus('start',start,{...driver,profileId:randomUUID()}),AccessDenied);
      const trip=(await bus('start',start,driver)).id;
      const rider={route,trip,student:row.id};
      const guardian=(await client.query(`SELECT id FROM auth_profiles WHERE institution_id=$1 AND campus_id=$2
        AND account_id=$3 AND profile_type='PARENT'`,[term.institutionId,campusId,parent.accountId])).rows[0].id;
      await client.query(`INSERT INTO notification_device_tokens(institution_id,account_id,profile_id,platform,token)
        VALUES($1,$2,$3,'ANDROID','rollback-only')`,[term.institutionId,parent.accountId,guardian]);
      const queued=async()=> (await client.query(`SELECT profile_id,channel,payload_json FROM notification_delivery_queue
        WHERE institution_id=$1 AND payload_json->>'notificationCode'='TRANSPORT_ALERT'`,[term.institutionId])).rows;
      await bus('delay',{route,trip,minutes:5},driver);
      await bus('delay',{route,trip,minutes:5},driver);
      assert.equal((await queued()).length,2);
      await client.query(`INSERT INTO user_notification_preferences(account_id,profile_id,notification_code,is_enabled)
        VALUES($1,$2,'TRANSPORT_ALERT',false)`,[parent.accountId,guardian]);
      await bus('delay',{route,trip,minutes:8},driver);
      assert.equal((await queued()).length,2);
      await client.query(`UPDATE user_notification_preferences SET is_enabled=true WHERE profile_id=$1
        AND notification_code='TRANSPORT_ALERT'`,[guardian]);
      await bus('position',{route,trip,lat:12,lng:77,accuracy:10},driver);
      await bus('mark',{...rider,mark:'Boarded'},driver);
      await assert.rejects(bus('finish',{route,trip},driver),SetupConflict);
      await assert.rejects(bus('mark',{...rider,mark:'Boarded'},driver),SetupConflict);
      assert.equal((await bus('list',{studentId:studentIds[0]},parent)).items.length,0);
      const view=(await bus('list',{studentId:row.id},parent)).items[0];
      assert.equal(view.position.lat,12);
      assert.equal(view.events[0].mark,'Boarded');
      assert.equal(view.driver,undefined);
      await bus('mark',{...rider,mark:'Alighted'},driver);
      await bus('delay',{route,trip,minutes:0},driver);
      const notices=await queued();
      assert.equal(notices.length,6);
      assert.equal(notices.filter(x=>x.channel==='PUSH').length,3);
      assert.equal((await client.query(`SELECT count(*)::int AS n FROM communication_inbox i
        JOIN notification_delivery_queue q ON q.message_id=i.last_message_id AND q.profile_id=i.profile_id
        WHERE i.institution_id=$1 AND i.profile_id=$2 AND i.is_unread AND q.channel='IN_APP'
        AND q.payload_json->>'notificationCode'='TRANSPORT_ALERT'`,[term.institutionId,guardian])).rows[0].n,3);
      assert.ok(notices.every(x=>x.profile_id===guardian&&x.payload_json.metaJson.deepLink==='transport.html'
        && !JSON.stringify(x.payload_json).includes(row.id)));
      assert.equal((await bus('list',{studentId:row.id},parent)).items[0].position,null);
      await bus('finish',{route,trip},driver);
      assert.equal((await bus('list',{studentId:row.id},parent)).items[0].position,null);
      assert.equal((await bus('log',{trip})).rows[0].events.length,2);
      await bus('remove',assignment);
    }
    const librarian={...admin,permissions:['library.manage']};
    const lib=(action:Parameters<typeof circulate>[3],input:object)=>circulate(client,term,librarian,action,{...input,manage:true});
    const reader=(studentId:string,tab:string)=>circulate(client,term,{...family,permissions:['library.view']},'list',{studentId,tab});
    const book=(await lib('title',{title:'Sea',author:'Author'})).id;
    const open=()=>circulate(client,term,{...family,permissions:['library.view']},'open',{studentId:row.id,book});
    await lib('resource',{book,audience:'Staff',url:'https://example.org/book'});
    assert.equal((await reader(row.id,'Digital')).items.length,0);
    await assert.rejects(open(),AccessDenied);
    const pdf=Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
    await lib('resource',{book,audience:'Section',section,pdf});
    assert.equal((await reader(row.id,'Digital')).items.length,1);
    assert.equal((await open()).pdf,pdf);
    await lib('recommend',{book,student:row.id,reason:'Explore the ocean'});
    assert.equal((await reader(row.id,'Recommended')).items.length,1);
    assert.equal((await reader(studentIds[0],'Recommended')).items.length,0);
    await client.query(`UPDATE students SET student_mobile=(SELECT mobile FROM auth_accounts WHERE id=$3)
      WHERE institution_id=$1 AND id=$2`,[term.institutionId,row.id,family.accountId]);
    const studentProgress=(revision:number,percentage:number)=>circulate(client,term,
      {...family,roleCode:'STUDENT',permissions:['library.view']},'progress',{book,studentId:row.id,revision,percentage});
    await studentProgress(0,25);
    await assert.rejects(studentProgress(0,50),SetupConflict);
    await studentProgress(1,100);
    assert.equal((await reader(row.id,'Reading')).items[0].percentage,100);
    assert.equal((await reader(studentIds[0],'Reading')).items.length,0);
    const usage=(await lib('report',{})).items[0];
    assert.equal(Number(usage.completed),1);
    assert.equal(Number(usage.opens),1);
    await lib('hide',{book});
    await assert.rejects(open(),AccessDenied);
    assert.equal((await reader(row.id,'Recommended')).items[0].format,null);
    const copy=(await lib('copy',{book,barcode:'A1',shelf:'East'})).id;
    await lib('policy',{days:7,limit:2,renewals:2,grace:1,rate:100});
    const issue={book,barcode:'A1',kind:'Student',borrower:row.id};
    const loan=(await lib('issue',issue)).id;
    assert.equal((await lib('list',{tab:'Copies'})).items[0].status,'Issued');
    assert.equal((await reader(row.id,'Catalog')).items[0].available,0);
    assert.equal((await reader(studentIds[0],'Issued')).items.length,0);
    await assert.rejects(lib('status',{id:copy,status:'Lost'}),SetupConflict);
    await lib('renew',{id:loan,due:(await reader(row.id,'Issued')).items[0].due});
    const second={...issue,borrower:studentIds[0]};
    const hold=(await lib('reserve',second)).id;
    await assert.rejects(lib('renew',{id:loan,due:(await reader(row.id,'Issued')).items[0].due}),/waiting/);
    await lib('policy',{days:14,limit:2,renewals:1,grace:0,rate:0});
    await assert.rejects(lib('issue',{...issue,borrower:studentIds[1]}),SetupConflict);
    const exit={id:row.id,revision:row.revision,cleared:true,kind:'Withdrawn',reason:'Leaving'};
    await assert.rejects(run('exit',exit,true),/Return library/);
    await client.query(`UPDATE library_loans SET due=(now() AT TIME ZONE 'Asia/Kolkata')::date-4
      WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[term.institutionId,campusId,loan]);
    const overdue=(await lib('list',{tab:'Overdue'})).items[0];
    await lib('return',{id:loan,due:overdue.due});
    assert.equal(Number((await reader(row.id,'Fines')).items[0].fine),300);
    await assert.rejects(run('exit',exit,true),/Return library/);
    await lib('settle',{id:loan,settlement:'Waived',note:'Approved by principal'});
    assert.equal((await lib('issue',second)).id,hold);
    assert.equal((await lib('list',{tab:'Waiting'})).items.length,0);
    const bursar={...admin,permissions:['fees.plan.manage','fees.collect','fees.discount.request','fees.discount.review','fees.refund','fees.reconcile']};
    const payer={...family,permissions:['fees.view']};
    const fee=(action:Parameters<typeof feeAction>[3],data:object)=>feeAction(client,bursar,term,action,data);
    const plan=(await fee('plan',{name:'Standard',due:'2026-06-01',components:[{name:'Tuition',amount:15000}]})).id;
    const invoice=(await fee('issue',{plan,student:row.id})).id;
    const payment={invoice,amount:5000,method:'Cash',reference:'TXN-1',balance:15000};
    const receipt=(await fee('collect',payment)).id;
    await assert.rejects(fee('collect',{...payment,reference:'TXN-2'}),SetupConflict);
    await assert.rejects(fee('collect',{...payment,balance:10000,amount:10001}),SetupConflict);
    await assert.rejects(feeAction(client,payer,term,'receipts',{invoice,studentId:studentIds[0]}),AccessDenied);
    const summary=await feeAction(client,payer,term,'list',{studentId:row.id});
    assert.equal(Number(summary.items[0].balance),10000);
    await assert.rejects(run('exit',{id:row.id,revision:row.revision,cleared:true,kind:'Withdrawn',reason:'Leaving'},true),SetupConflict);
    const request=(await fee('request',{invoice,amount:2000,note:'School award'})).id;
    const review={invoice,request,decision:'Approved',note:'Verified award'};
    await assert.rejects(fee('review',review),SetupConflict);
    const reviewer={...bursar,accountId:account.account_id,profileId:(await client.query(
      'SELECT id FROM auth_profiles WHERE institution_id=$1 AND account_id=$2',[term.institutionId,account.account_id])).rows[0].id};
    await feeAction(client,reviewer,term,'review',review);
    await assert.rejects(feeAction(client,reviewer,term,'review',review),SetupConflict);
    const statement={invoice,receipt,reference:payment.reference,amount:5000,note:'June statement'};
    assert.equal((await fee('reconcile',{...statement,amount:4999})).outcome,'Mismatch');
    assert.equal((await fee('reconcile',statement)).outcome,'Matched');
    await assert.rejects(fee('reconcile',statement),SetupConflict);
    await fee('collect',{...payment,reference:'TXN-2',balance:8000,amount:8000});
    await fee('refund',{...statement,reference:'RET-1',amount:1200});
    await assert.rejects(fee('refund',{...statement,reference:'RET-2',amount:3801}),SetupConflict);
    const detail=await feeAction(client,payer,term,'receipts',{invoice,studentId:row.id});
    assert.equal(detail.receipts.length,2);
    assert.equal(Number(detail.item.balance),1200);
    assert.equal(detail.concessions[0].reason,null);
    assert.equal(detail.events.length,1);
    assert.equal(detail.events[0].note,null);
    await assert.rejects(run('exit',{id:row.id,revision:row.revision,cleared:true,kind:'Withdrawn',reason:'Leaving'},true),SetupConflict);
    await fee('collect',{...payment,reference:'TXN-3',balance:1200,amount:1200});
    const course=refs.sections[0].course;
    const target=(await client.query(`INSERT INTO campus_course_sections(campus_id,course_id,section_name,campus_course_offering_id)
      SELECT campus_id,course_id,'Transfer test',campus_course_offering_id FROM campus_course_sections
      WHERE id=$1 AND campus_id=$2 RETURNING id`,[section,campusId])).rows[0].id;
    const transfer={id:row.id,revision:row.revision,kind:'Transferred',destination:campusId,
      section:target,reason:'Section change',roll:'04'};
    await lib('resource',{book,audience:'Section',section,pdf});
    assert.equal((await reader(row.id,'Digital')).items.length,1);
    await run('move',transfer,true);
    assert.equal((await reader(row.id,'Digital')).items.length,0);
    assert.equal((await reader(row.id,'Recommended')).items[0].format,null);
    await assert.rejects(open(),AccessDenied);
    assert.equal((await reader(studentIds[0],'Digital')).items.length,1);
    await assert.rejects(run('move',transfer,true),SetupConflict);
    const nextCourse=refs.sections.find(x=>x.course!==course)!.course;
    const next=(await client.query(`WITH y AS (
      INSERT INTO institution_academic_years(institution_id,year_code,display_name,start_date,end_date)
      VALUES($1,'2027','Next','2027-04-01','2028-03-31') RETURNING id
    ), o AS (
      INSERT INTO campus_course_offerings(institution_id,campus_id,course_id,academic_year_id)
      SELECT $1,$2,$3,y.id FROM y RETURNING id
    ) INSERT INTO campus_course_sections(campus_id,course_id,section_name,campus_course_offering_id)
      SELECT $2,$3,'A',o.id FROM o RETURNING id`,[term.institutionId,campusId,nextCourse])).rows[0].id;
    const moved=(await run('list',{search:admitted.admission},true)).items[0];
    assert.equal(moved.section,target);
    await run('move',{...transfer,revision:moved.revision,kind:'Promoted',section:next},true);
    const promoted=(await run('list',{search:admitted.admission},true)).items[0];
    assert.equal(promoted.section,next);
    assert.equal((await client.query('SELECT FROM student_academic_details WHERE institution_id=$1 AND student_id=$2 AND NOT is_current',
      [term.institutionId,row.id])).rowCount,1);
    const key={id:row.id,revision:promoted.revision};
    await run('issue',{...key,kind:'Bonafide'},true);
    await assert.rejects(run('issue',{...key,kind:'Transfer'},true),SetupConflict);
    await run('exit',{...key,kind:'Withdrawn',reason:'Leaving school',cleared:true},true);
    const closed=(await run('list',{search:admitted.admission},true)).items[0];
    const tc={id:row.id,revision:closed.revision,kind:'Transfer'};
    const cert=await run('issue',tc,true);
    assert.equal(cert.history.length,6);
    await assert.rejects(run('issue',tc,true),SetupConflict);
    assert.equal((await run('reserve',{id:waiting.id,version:2})).status,'Reserved');
  }
  await client.query('ROLLBACK TO SAVEPOINT registrar');
  const plan = {institutionId:scope.institutionId,plan:'Test plan',trial:true,expiry:'2099-01-01',studentLimit:2,campusLimit:1,version:0};
  await saveContract(client,actor,plan);
  await assert.rejects(saveContract(client,actor,plan),SetupConflict);
  await client.query("UPDATE institutions SET launch_state='LIVE' WHERE id=$1",[scope.institutionId]);
  assert.equal(await generate(client,scope.institutionId),false);
  await saveContract(client,actor,{...plan,trial:false,version:1});
  const id=scope.institutionId;
  await saveRates(client,actor,{institutionId:id,contractVersion:2,version:0,enabled:true,setup:1000,student:555,annual:500});
  assert.equal(await generate(client,id),true);
  assert.equal(await generate(client,id),false);
  const bill=(await client.query('SELECT * FROM subscription_bills WHERE institution_id=$1',[id])).rows[0];
  assert.equal(Number(bill.total_paise),2610);
  for(const mode of ['test','live']) {
    await reserve(client,id,bill.id,mode,actor);
    await reconcile(client,id,bill.id,mode,async p=>{
      assert.equal(p.amount,2610);
      return {id:'plink_'+mode,short_url:'https://rzp.io/test',status:'paid'};
    });
    const paid=(await client.query('SELECT paid_at FROM subscription_bills WHERE institution_id=$1 AND id=$2',[id,bill.id])).rows[0].paid_at;
    assert.equal(Boolean(paid),mode==='live');
  }
  await saveContract(client,actor,{...plan,trial:false,version:2});
  const paused=await client.query('SELECT enabled FROM subscription_rates WHERE institution_id=$1',[id]);
  assert.equal(paused.rows[0].enabled,false);
  const blocked = async (sql:string)=>{
    await client.query('SAVEPOINT capacity');
    await assert.rejects(client.query(sql,[scope.institutionId]),{code:'GG001'});
    await client.query('ROLLBACK TO SAVEPOINT capacity');
  };
  await blocked("INSERT INTO campuses(institution_id,code,name) VALUES($1,'NEW','Test')");
  await blocked("INSERT INTO students(institution_id,student_unique_id,first_name,full_name) VALUES($1,'NEW','Example','Example')");
  await client.query('UPDATE students SET soft_deleted=true WHERE institution_id=$1',[scope.institutionId]);
  await client.query('UPDATE students SET soft_deleted=false WHERE institution_id=$1',[scope.institutionId]);
  await client.query("UPDATE institution_licenses SET expires_on='2000-01-01' WHERE institution_id=$1",[scope.institutionId]);
  await client.query('UPDATE students SET soft_deleted=true WHERE institution_id=$1',[scope.institutionId]);
  await blocked('UPDATE students SET soft_deleted=false WHERE institution_id=$1');
  console.log('Import, invitation, subscription, timetable, exams, enrollment, library and fees checks passed');
} finally {
  await client.query('ROLLBACK');
  client.release();
  await db.end();
}
