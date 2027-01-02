import {compliance} from '../src/repositories/attendance-compliance.js';
import { assigned,fileOwner } from '../src/repositories/private-files.js';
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
import {alreadyEnrolled} from '../src/repositories/enrollment.js';
import { readPlan, savePlan, syncCalendar } from '../src/services/timetable.js';
import {attendanceDay} from '../src/services/attendance-service.js';
import { execute, type Command } from '../src/services/exams.js';
import { execute as enroll } from '../src/services/enrollment.js';
import { feeAction } from '../src/services/manual-fees.js';
import { circulate } from '../src/services/library.js';
import {claim as claimLoan,profiles as loanProfiles} from '../src/repositories/library-reminders.js';
import {deliver as deliverLoan,notify as notifyLoan} from '../src/services/library-reminders.js';
import { execute as transport } from '../src/services/transport.js';
import { AccessDenied } from '../src/services/timetable.js';
import {perform as governance} from '../src/services/governance.js';
import {perform as accreditation} from '../src/services/accreditation.js';
import {perform as surveys} from '../src/services/surveys.js';
import * as gifts from '../src/repositories/giving-payments.js';
import * as giftControls from '../src/repositories/giving-controls.js';
import * as guests from '../src/repositories/public-giving.js';
import {perform as giving} from '../src/services/giving.js';
import {deliver as remind} from '../src/services/governance-reminders.js';
import { emptySchedule } from '../src/services/schedule-rules.js';
import * as schedules from '../src/repositories/timetable.js';
import { db } from '../src/db.js';
import { env } from '../src/config.js';
import { template,readWorkbook,ImportError } from '../src/services/import-workbook.js';
import { processRows } from '../src/services/people-import.js';
import { provision } from '../src/repositories/onboarding.js';
import { schoolSchema,starters } from '../src/services/onboarding.js';

import {execute as planning} from '../src/services/planning.js';

import {execute as executive,runPlan} from '../src/services/executive.js';
import {settings,recipient} from '../src/repositories/executive-reporting.js';
import {publish,assess} from '../src/services/executive-reporting.js';
import {execute as career} from '../src/services/alumni.js';
import {execute as helpdesk} from '../src/services/support.js';
import {execute as learning} from '../src/services/lms.js';

const client = await db.connect();
try {
  env.STUDENT_PII_SECRET = randomUUID();
  await client.query('BEGIN');
  for (const file of ['083_tenant_routing','084_institution_onboarding','085_institution_readiness','086_people_import','087_user_invitations','088_institution_licenses','089_subscription_billing','090_academic_timetable','091_exams','092_company_ceo_permissions','093_student_lifecycle','094_manual_fees','095_fee_reviews','096_library','097_library_reading','098_transport','119_transport_progress','121_admission_review','122_academic_planning','123_lms','124_personalized_learning','125_learning_assistant','126_reading_journey','127_life_skills','128_student_portfolio','129_parent_meetings','130_support_ticketing','131_school_events','132_student_groups','133_alumni_careers','134_executive_dashboard','135_executive_targets','136_executive_reporting','137_executive_intelligence','138_strategic_planning','139_governance','140_accreditation','141_surveys','142_giving','143_giving_payments','144_giving_controls','145_public_giving','146_giving_utilization','147_security']) {
    // Older definitions can invalidate views expanded by subsequent migrations.
    if ((await client.query('SELECT 1 FROM schema_migrations WHERE id=$1',[file+'.sql'])).rowCount) continue;
    const migration = await readFile('sql/migrations/'+file+'.sql','utf8');
    await client.query(migration);
    await client.query(migration);
  }
  const actor = (await client.query('SELECT account_id AS "accountId",id AS "profileId" FROM auth_profiles LIMIT 1')).rows[0];
  await client.query(await readFile('sql/migrations/175_admission_portal.sql','utf8'));
  await client.query(await readFile('sql/migrations/176_admissions_crm.sql','utf8'));
  await client.query(await readFile('sql/migrations/177_student_documents.sql','utf8'));
  await client.query(await readFile('sql/migrations/178_advanced_library.sql','utf8'));
  // Staging has applied all migrations. Do not reinstall the superseded calendar function.
  assert((await client.query("SELECT to_regclass('school_section_days') AS projection")).rows[0].projection);
  await client.query('SAVEPOINT security_checks');
  await client.query(`CREATE TEMP TABLE attendance_sessions(
    institution_id uuid,campus_id uuid,attendance_date date,is_active boolean,
    taken_by_staff_id uuid,taken_by_account_id uuid,created_by uuid,updated_by uuid) ON COMMIT DROP`);
  const reportSchool=randomUUID(),reportCampus=randomUUID(),otherCampus=randomUUID(),marker=randomUUID();
  await client.query(`INSERT INTO attendance_sessions VALUES
    ($1,$2,'2026-01-02',true,$3,NULL,NULL,NULL),($1,$2,'2026-01-02',true,$3,NULL,NULL,NULL),
    ($1,$2,'2026-01-03',true,NULL,NULL,NULL,NULL),($1,$4,'2026-01-04',true,$3,NULL,NULL,NULL),
    ($4,$2,'2026-01-04',true,$3,NULL,NULL,NULL),($1,$2,'2026-01-04',false,$3,NULL,NULL,NULL)`,
    [reportSchool,reportCampus,marker,otherCampus]);
  const report=await compliance(reportSchool,[reportCampus],{fromDate:'2026-01-01',toDate:'2026-01-31',dayCount:31},client);
  assert.deepEqual(report.diagnostics,{sessions:3,mappedActors:2,unmappedActors:1});
  assert.equal(report.rows.length,1);
  assert.equal(report.rows[0].actual_periods,2);
  assert.equal(report.rows[0].marked_days,1);
  assert.equal(await assigned(randomUUID(),randomUUID(),randomUUID(),null,client),false);
  for (const category of ['staff-photos','student-photos','staff-documents','notice-attachments','homework-attachments','attendance-leave-docs']) {
    assert.equal(await fileOwner(category,randomUUID(),randomUUID(),'/missing',client),undefined);
  }
  const student=(await client.query('SELECT id,institution_id FROM students WHERE is_active AND NOT soft_deleted LIMIT 1')).rows[0];
  if (student) {
    const url='/uploads/student-photos/'+student.id+'.jpg';
    await client.query('UPDATE students SET profile_photo_url=$3 WHERE id=$1 AND institution_id=$2',[student.id,student.institution_id,url]);
    assert.equal((await fileOwner('student-photos',student.institution_id,student.id,url,client)).student_id,student.id);
    assert.equal(await fileOwner('student-photos',randomUUID(),student.id,url,client),undefined);
  }
  const sessions=(await client.query(`INSERT INTO auth_sessions
    (account_id,active_profile_id,access_token_hash,refresh_token_hash,expires_at,refresh_expires_at)
    SELECT $1,$2,gen_random_uuid()::text,gen_random_uuid()::text,now()+interval '1 hour',now()+interval '1 day'
    FROM generate_series(1,2) RETURNING id`,[actor.accountId,actor.profileId])).rows.map(row=>row.id);
  const remaining=async()=> (await client.query('SELECT id FROM auth_sessions WHERE id=ANY($1::uuid[]) AND revoked_at IS NULL',[sessions])).rows;
  await client.query("SELECT set_config('gg.retain_session',$1,true)",[sessions[0]]);
  await client.query("UPDATE auth_accounts SET is_active=true,is_locked=false,password_hash=gen_random_uuid()::text WHERE id=$1",[actor.accountId]);
  assert.deepEqual(await remaining(),[{id:sessions[0]}]);
  await client.query('UPDATE auth_accounts SET is_locked=true WHERE id=$1',[actor.accountId]);
  assert.deepEqual(await remaining(),[]);
  await client.query('ROLLBACK TO security_checks');
  const requestId = randomUUID();
  const school = schoolSchema.parse({requestId,name:requestId,shortName:'Test',address:'Test',city:'Test',
    state:'Test',pin:'500001',adminName:'Admin',mobile:'9995552221',template:'PRIMARY',classes:Array.from({length:5},(_,i)=>({name:'Class '+(i+1),sections:[{code:'A'}]})),startDate:'2026-04-01',endDate:'2027-03-31'});
  const {job} = await provision(client,actor,school,starters[1],requestId.slice(0,8),null,randomUUID());
  await client.query("INSERT INTO institution_subjects(institution_id,subject_name) VALUES($1,'English')",[job.institutionId]);
  const campusId = (await client.query('SELECT campus_id FROM onboarding_jobs WHERE id=$1',[requestId])).rows[0].campus_id;
  const defaults=await client.query(`SELECT school_plan_allows($1,'HOMEWORK') AS homework,
    school_plan_allows($1,'FEES_MANAGEMENT') AS fees`,[job.institutionId]);
  assert.deepEqual(defaults.rows[0],{homework:true,fees:false});
  // The rest of this fixture exercises the full catalog, including non-core modules.
  await client.query('UPDATE institutions SET core_defaults=false WHERE id=$1',[job.institutionId]);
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
  const {periodLabels}=await import('../src/repositories/dashboard.js');
  const periods=[{yearId,sectionId:refs.sections[0].id,subjectId:refs.subjects[0].id}];
  const [label]=await periodLabels(client,term.institutionId,campusId,periods);
  assert.equal(label.subject,refs.subjects[0].name);
  assert.equal(label.course+' / '+label.section,refs.sections[0].name);
  assert.deepEqual(await periodLabels(client,randomUUID(),campusId,periods),[]);
  assert.deepEqual(await periodLabels(client,term.institutionId,randomUUID(),periods),[]);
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
  assert.equal((await schedules.options(term.institutionId,family,undefined,client)).campuses[0].id,campusId);
  assert.deepEqual((await schedules.options(term.institutionId,{...family,tenantId:randomUUID()},undefined,client)).campuses,[]);
  const monday='2026-04-06';
  await client.query('SAVEPOINT calendar_test');
  await client.query("UPDATE feature_flags SET is_enabled=true WHERE feature_code='TIMETABLE' AND scope_type='PRODUCT'");
  const saturday='2026-04-11';
  const calendarPlan={...draft,events:[
    {kind:'Holiday' as const,title:'Closed',from:monday,to:monday,id:randomUUID()},
    {kind:'Working' as const,title:'Make-up',from:saturday,to:saturday,pattern:1,id:randomUUID()},
    {kind:'Event' as const,title:'Exhibition',from:saturday,to:saturday,id:randomUUID()},
    {kind:'Vacation' as const,title:'Break',from:'2026-04-07',to:'2026-04-08',id:randomUUID()}
  ]};
  const sectionId=refs.sections[0].id;
  const classTeacher=refs.teachers[0].id;
  await client.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,staff_id,valid_from,valid_to)
    SELECT $1,$2,id,$3,'2026-04-06','2026-04-12' FROM software_class_assignment_roles WHERE role_type='GENERAL' AND is_active LIMIT 1`,
    [term.institutionId,sectionId,classTeacher]);
  const expected=async()=> (await compliance(term.institutionId,[campusId],{fromDate:monday,toDate:'2026-04-12',dayCount:7},client))
    .rows.find(x=>x.staff_id===classTeacher)?.expected_periods;
  assert.equal(await expected(),5);
  assert.equal(await savePlan(client,actor,{...input,version:2,plan:calendarPlan},false),3);
  assert.equal(await expected(),5);
  assert.equal(await savePlan(client,actor,{...input,version:3,plan:calendarPlan},true),4);
  assert.equal(await expected(),3);
  const week=await readPlan(term,family,false,monday,undefined,client);
  assert.equal(week.days?.[0].working,false);
  assert.equal(week.days?.[5].working,true);
  assert.equal(week.days?.[5].slots.length,1);
  assert.deepEqual(attendanceDay(calendarPlan,sectionId,monday,'EVERY_PERIOD').summary.periods,[]);
  assert.deepEqual(attendanceDay(calendarPlan,sectionId,saturday,'EVERY_PERIOD').summary.periods,[1]);
  assert.equal(attendanceDay(calendarPlan,sectionId,saturday,'ONCE_DAILY').summary.events.length,2);
  const projection=await client.query(`SELECT working,pattern,published_version FROM school_calendar_days
    WHERE institution_id=$1 AND campus_id=$2 AND academic_year_id=$3 AND school_date=$4`,[term.institutionId,campusId,yearId,saturday]);
  assert.deepEqual(projection.rows,[{working:true,pattern:1,published_version:4}]);
  const half={kind:'Working' as const,id:randomUUID(),title:'Early close',sections:[sectionId],from:monday,to:monday,cutoff:'09:30'};
  const closed={kind:'Holiday' as const,id:randomUUID(),title:'Study leave',sections:[sectionId],from:'2026-04-07',to:'2026-04-07'};
  const scopedPlan={...draft,events:[half,closed]};
  await assert.rejects(savePlan(client,actor,{...input,version:4,plan:{...draft,events:[{...half,sections:[randomUUID()]}]}},true),SetupConflict);
  await savePlan(client,actor,{...input,version:4,plan:scopedPlan},true);
  assert.equal(await expected(),4);
  assert.equal((await syncCalendar(term,0,client,[])).events?.length,0);
  assert.equal((await syncCalendar(term,0,client,[sectionId])).events?.length,2);
  assert.equal(attendanceDay(scopedPlan,sectionId,monday,'EVERY_PERIOD').lessons?.length,0);
  assert.equal(attendanceDay(scopedPlan,randomUUID(),closed.from,'ONCE_DAILY').summary.working,true);
  assert.equal((await client.query('SELECT closes_at::text FROM school_section_days WHERE institution_id=$1 AND campus_id=$2 AND academic_year_id=$3 AND section_id=$4 AND school_date=$5',
    [term.institutionId,campusId,yearId,sectionId,monday])).rows[0].closes_at,'09:30:00');
  const emergency={...closed,sections:undefined,id:randomUUID(),category:'Emergency' as const,from:monday,to:monday};
  await savePlan(client,actor,{...input,version:5,plan:{...draft,events:[half,closed,emergency]}},true);
  assert.equal(await expected(),3);
  assert.equal(attendanceDay({...draft,events:[half,emergency]},sectionId,monday,'TWICE_DAILY').summary.working,false);
  await client.query('ROLLBACK TO SAVEPOINT calendar_test');
  console.log('Published school days, draft isolation, closures, make-up timetable and compliance passed.');
  for (const roleCode of ['PARENT','TEACHER']) {
    const week=await readPlan(term,{...parent,roleCode},false,monday,undefined,client);
    assert.equal(week.days?.[0].slots.length,1,roleCode);
    assert.equal(week.plan,undefined);
  }
  assert.equal((await readPlan(term,parent,false,monday,randomUUID(),client)).days?.[0].slots.length,0);
  assert.equal((await readPlan(term,actor,true,monday,undefined,client)).history?.[0].version,2);
  const admin={...family,accountId:actor.accountId,roleCode:'PRINCIPAL',permissions:['exams.manage','exams.report']};
  {
    const manager={...admin,permissions:['surveys.view','surveys.manage']};
    const guardian={...family,permissions:['surveys.view']};
    const run=(op:string,body:object,a=manager):Promise<any>=>surveys(client,a,term,op,body);
    const v={title:'Family survey',category:'Parent satisfaction',audience:'PARENT',deadline:'2099-05-01',questions:['I feel heard','The facilities are good']};
    await assert.rejects(run('create',v,guardian),AccessDenied);
    const {id}=await run('create',v);
    await assert.rejects(run('create',{...v,category:'Teacher evaluation',teacher:randomUUID()}),AccessDenied);
    assert.equal((await run('list',{},guardian)).rows[0].id,id);
    const vote={id,ratings:[5,2],comment:'helpful'};
    await assert.rejects(run('respond',{...vote,ratings:[4]},guardian));
    await assert.rejects(surveys(client,guardian,{...term,campusId:randomUUID()},'respond',vote),AccessDenied);
    await assert.rejects(surveys(client,guardian,{...term,institutionId:randomUUID()},'respond',vote),AccessDenied);
    await run('respond',vote,guardian);
    await assert.rejects(run('respond',vote,guardian),SetupConflict);
    assert.equal((await run('list',{},guardian)).rows[0].done,true);
    await assert.rejects(run('report',{id}),AccessDenied);
    await run('close',{id});
    await assert.rejects(run('respond',vote,guardian),AccessDenied);
    await assert.rejects(run('report',{id},guardian),AccessDenied);
    assert.deepEqual(await run('report',{id}),{suppressed:true});
    const t=(await client.query('SELECT * FROM survey_totals WHERE institution_id=$1 AND campus_id=$2 AND survey_id=$3',
      [term.institutionId,campusId,id])).rows[0];
    assert.deepEqual(t.sums.map(Number),[5,2]);
    assert.equal(t.positive,1);
    assert.equal(t.responses,1);
    await client.query('SAVEPOINT evaluation');
    const ward=(await schedules.wards(term.institutionId,guardian,client))[0].studentId;
    await client.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,staff_id)
      SELECT $1,d.campus_course_section_id,r.id,$4 FROM student_academic_details d CROSS JOIN software_class_assignment_roles r
      WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=$3 AND d.is_current AND d.is_active AND r.is_active LIMIT 1`,
      [term.institutionId,campusId,ward,refs.teachers[0].id]);
    const evaluation=await run('create',{...v,category:'Teacher evaluation',teacher:refs.teachers[0].id});
    assert.equal((await run('list',{},guardian)).rows[0].id,evaluation.id);
    await client.query("UPDATE class_section_staff_assignments SET valid_to='2001-01-01' WHERE institution_id=$1 AND staff_id=$2",
      [term.institutionId,refs.teachers[0].id]);
    await assert.rejects(run('respond',{...vote,id:evaluation.id},guardian),AccessDenied);
    await client.query('ROLLBACK TO SAVEPOINT evaluation');
  }
  const teacher={...family,roleCode:'TEACHER',permissions:['exams.marks.entry']};
  const viewer={...family,permissions:['exams.view','exams.export']};
  {
    const leader={...admin,permissions:['planning.view','planning.manage']};
    const faculty={...teacher,permissions:['planning.view','planning.teach']};
    const guardian={...family,permissions:['planning.view']};
    const studentId=(await schedules.wards(term.institutionId,family,client))[0].studentId;
    const course={section:refs.sections[0].id,subject:refs.subjects[0].id};
    const plan=(action:Parameters<typeof planning>[3],body:object,user=leader):Promise<any>=>
      planning(client,term,user,action,{...course,...body});
    const draftUnit={title:'Fractions',objective:'Compare halves and quarters',target:2,due:monday};
    const unit=(await plan('unit',draftUnit)).id;
    assert.equal((await plan('list',{})).progress[0].total,0);
    assert.equal((await plan('list',{studentId},guardian)).units.length,0);
    await assert.rejects(plan('publish',{id:unit,version:1},faculty),AccessDenied);
    await plan('publish',{id:unit,version:1});
    await assert.rejects(plan('remove',{id:unit,version:1}),SetupConflict);
    const slot={unit,teacher:refs.teachers[0].id,day:monday,period:1,topic:'Halves',activity:'Fold paper'};
    await assert.rejects(plan('lesson',{...slot,period:2},faculty),SetupConflict);
    await assert.rejects(plan('lesson',{...slot,teacher:randomUUID()},faculty),AccessDenied);
    const id=(await plan('lesson',slot,faculty)).id;
    await client.query('SAVEPOINT double_period');
    await assert.rejects(plan('lesson',slot,faculty),{code:'23505'});
    await client.query('ROLLBACK TO double_period');
    const done={id,version:1,reflection:'Private teaching note'};
    await assert.rejects(plan('complete',{...done,studentId},guardian),AccessDenied);
    await plan('complete',done,faculty);
    await assert.rejects(plan('complete',done,faculty),SetupConflict);
    const shared=await plan('list',{studentId},guardian);
    assert.equal(shared.coverage.percent,50);
    assert.equal(shared.lessons.length,0);
    assert.equal(shared.progress.length,0);
    assert.equal((await plan('list',{})).progress[0].completed,1);
    await assert.rejects(plan('list',{studentId:randomUUID()},guardian),AccessDenied);
    await assert.rejects(plan('list',{section:randomUUID()}),AccessDenied);
    await assert.rejects(planning(client,{...term,campusId:randomUUID()},leader,'list',{}),SetupConflict);
  }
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
  const d={...scope,role:'TEACHER',profileId:actor.profileId,kind:'message',action:'save',revision:randomUUID(),fields:{body:'Private'}} as const;
  const key=randomUUID();
  assert.ok((await privateDraft(client,d,actor.accountId,key)).ok);
  assert.ok((await privateDraft(client,d,actor.accountId,key)).ok);
  assert.equal((await privateDraft(client,{...d,revision:randomUUID()},actor.accountId,key)).ok,false);
  assert.deepEqual((await privateDraft(client,{...d,action:'read'},actor.accountId,key)).draft.fields,d.fields);
  assert.equal((await privateDraft(client,{...d,action:'read',profileId:randomUUID()},actor.accountId,key)).draft,null);
  assert.equal((await privateDraft(client,{...d,action:'read',role:'PARENT'},actor.accountId,key)).draft,null);
  assert.ok((await privateDraft(client,{...d,campusId:undefined,revision:randomUUID()},actor.accountId,key)).ok);
  assert.equal((await privateDraft(client,{...d,action:'read'},actor.accountId,key)).draft.revision,d.revision);
  await client.query('ROLLBACK TO offline');
  const view:Command={...exam,mode:'view',studentId:studentIds[0]};
  assert.equal((await execute(client,viewer,view,'detail')).card,undefined);
  const entry:Command={...exam,mode:'entry',version:2,paper:0,values:{[studentIds[0]]:85,[studentIds[1]]:'Absent'}};
  await assert.rejects(execute(client,teacher,entry,'publish'),AccessDenied);
  await assert.rejects(execute(client,{...teacher,accountId:randomUUID()},entry,'submit'),AccessDenied);
  await execute(client,teacher,entry,'submit');
  await execute(client,admin,{...exam,version:3,paper:0},'approve');
  const remarks={[studentIds[0]]:'Strong progress'};
  const published=await execute(client,admin,{...exam,version:4,notify:true,remarks},'publish');
  assert.ok(published.targets?.length);
  const card=(await execute(client,viewer,{...view,version:5},'export')).card;
  assert.equal(card?.grade,'A');
  assert.equal(card?.remark,'Strong progress');
  assert.equal(card?.breakdown[0].percentage,85);
  await assert.rejects(execute(client,viewer,{...view,version:5,wholeSection:true},'export'),AccessDenied);
  await assert.rejects(execute(client,viewer,{...view,version:4},'export'),SetupConflict);
  const manager={...admin,permissions:['exams.manage','exams.export']};
  const cards=(await execute(client,manager,{...exam,wholeSection:true,version:5},'export')).cards;
  assert.equal(cards?.length,2);
  assert.equal(cards?.filter(x=>x.remark).length,1);
  assert.equal((await execute(client,admin,{...exam,mode:'report'},'detail')).analytics?.passed,1);
  await assert.rejects(execute(client,viewer,{...view,studentId:randomUUID()},'detail'),AccessDenied);
  await assert.rejects(execute(client,admin,{...exam,institutionId:randomUUID()},'detail'),SetupConflict);
  await execute(client,teacher,{...entry,version:5,values:{[studentIds[0]]:75},reason:'Addition error'},'request');
  await execute(client,admin,{...exam,version:6,paper:0,reason:'Verified answer sheet'},'accept');
  assert.equal((await execute(client,viewer,view,'detail')).card,undefined);
  await client.query('SAVEPOINT roster_check');
  await client.query('UPDATE students SET is_active=false WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
    [term.institutionId,campusId,studentIds[1]]);
  const update={...exam,version:7};
  await assert.rejects(execute(client,admin,update,'roster'),SetupConflict);
  await execute(client,admin,{...update,reason:'Confirmed transfer'},'roster');
  const revised=(await execute(client,admin,exam,'detail')).exam;
  assert.equal(revised.students.length,1);
  assert.equal(revised.papers[0].status,'Draft');
  assert.deepEqual(revised.papers[0].marks,{[studentIds[0]]:75});
  await client.query('ROLLBACK TO roster_check');
  await execute(client,admin,{...exam,version:7,paper:0},'approve');
  await execute(client,admin,{...exam,version:8},'publish');
  assert.equal((await execute(client,viewer,view,'detail')).card?.grade,'C');
  if (process.argv.includes('--exams-only')) {
    console.log('Exam scheduling, marks, publication, card exports and corrections passed');
  } else {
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
    const form={dob:'2018-04-10',gender:'OTHER',previous:'Example Primary',declared:true};
    await assert.rejects(run('reserve',{id,version:1}),SetupConflict);
    await run('apply',{id,version:1,...form});
    assert.equal((await run('details',{id,version:2})).form.dob,form.dob);
    await run('schedule',{id,version:2,at:new Date(Date.now()-60000).toISOString(),kind:'Written',venue:'Hall A',maximum:50,pass:25});
    await assert.rejects(run('score',{id,version:3,marks:51}));
    await run('score',{id,version:3,marks:25});
    assert.equal((await run('list',{stage:'Qualified'})).items[0].assessment.marks,25);
    assert.equal((await run('reserve',{id,version:4})).status,'Reserved');
    const waiting=await run('enquire',{...enquiry,last:'Fourth'});
    await run('apply',{id:waiting.id,version:1,...form});
    await run('exempt',{id:waiting.id,version:2,reason:'Transfer policy'});
    assert.equal((await run('reserve',{id:waiting.id,version:3})).status,'Waiting');
    assert.equal((await run('list',{search:'Third'})).items[0].parent,enquiry.parent);
    const proof={id,version:6,birth:'Verified',guardian:'Verified',school:'Verified',confirmed:true,mobile:enquiry.mobile};
    await run('verify',{...proof,version:5,birth:'Missing'});
    await assert.rejects(run('approve',{id,version:6}),SetupConflict);
    await assert.rejects(run('verify',{...proof,mobile:'9999999999'}),SetupConflict);
    await run('verify',proof);
    const approval={id,version:7,roll:'03',plan:'Standard'};
    const admitted=await run('approve',approval);
    const year=(await run('list')).sections.find((s:{id:string})=>s.id===section).year;
    assert.equal(await alreadyEnrolled(client,term,id,year,form.dob),true);
    assert.equal(await alreadyEnrolled(client,term,waiting.id,year,form.dob),false);
    await assert.rejects(run('approve',approval),SetupConflict);
    assert.equal((await schedules.wards(term.institutionId,family,client)).length,3);
    const row=(await run('list',{search:admitted.admission},true)).items[0];
    assert.equal((await client.query('SELECT date_of_birth::text AS dob FROM students WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
      [term.institutionId,campusId,row.id])).rows[0].dob,form.dob);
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
      const fix={route,trip,lat:12,lng:77,accuracy:10};
      await assert.rejects(bus('position',fix,{...driver,profileId:randomUUID()}),AccessDenied);
      await assert.rejects(bus('position',{...fix,trip:randomUUID()},driver),AccessDenied);
      await bus('position',fix,driver);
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
      const second=(await bus('start',start,driver)).id;
      const arrival={route,trip:second,stop:'East'};
      await assert.rejects(bus('arrive',arrival,parent),AccessDenied);
      await assert.rejects(bus('arrive',{...arrival,stop:'West'},driver),SetupConflict);
      await bus('arrive',arrival,driver);
      await assert.rejects(bus('arrive',arrival,driver),SetupConflict);
      const own=(await bus('list',{studentId:row.id},parent)).items[0];
      assert.equal(own.arrived,true);
      assert.equal(own.reached,undefined);
      await bus('mark',{...rider,trip:second,mark:'Absent'},driver);
      assert.equal((await queued()).length,10);
      await bus('finish',{route,trip:second},driver);
      const drop=(await bus('start',{route,direction:'Drop'},driver)).id;
      await bus('mark',{...rider,trip:drop,mark:'Boarded'},driver);
      assert.equal((await bus('list',{},manager)).items[0].aboard,1);
      await bus('arrive',{...arrival,trip:drop},driver);
      assert.equal((await queued()).length,14);
      await bus('mark',{...rider,trip:drop,mark:'Alighted'},driver);
      await bus('finish',{route,trip:drop},driver);
      const missed=(await bus('start',{route,direction:'Drop'},driver)).id;
      await bus('arrive',{...arrival,trip:missed},driver);
      assert.equal((await queued()).length,16);
      await bus('mark',{...rider,trip:missed,mark:'Absent'},driver);
      await bus('finish',{route,trip:missed},driver);
      await bus('remove',assignment);
      assert.deepEqual((await bus('journeys',{studentId:row.id,page:1},parent)).items.map((e:{mark:string})=>e.mark),
        ['Absent','Alighted','Boarded','Absent','Alighted','Boarded']);
      assert.equal((await bus('journeys',{studentId:studentIds[0],page:1},parent)).items.length,0);
      await assert.rejects(bus('journeys',{studentId:randomUUID(),page:1},parent),AccessDenied);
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
    assert.equal((await lib('list',{tab:'Digital',format:'Link'})).items.length,0);
    assert.equal((await lib('list',{tab:'Digital',format:'PDF'})).items.length,1);
    assert.equal((await open()).pdf,pdf);
    await lib('recommend',{book,student:row.id,reason:'Explore the ocean'});
    assert.equal((await reader(row.id,'Recommended')).items.length,1);
    assert.equal((await reader(studentIds[0],'Recommended')).items.length,0);
    await client.query(`UPDATE students SET student_mobile=(SELECT mobile FROM auth_accounts WHERE id=$3)
      WHERE institution_id=$1 AND id=$2`,[term.institutionId,row.id,family.accountId]);
    {
      const educator={...teacher,permissions:['lms.view','lms.quiz.manage','lms.content.manage','lms.report.view']};
      const learner={...family,roleCode:'STUDENT',permissions:['lms.view','lms.attempt']};
      const guardian={...learner,roleCode:'PARENT'};
      const study=(action:Parameters<typeof learning>[3],payload:object={},user=educator):Promise<any>=>
        learning(client,term,user,action,{section,subject:refs.subjects[0].id,studentId:row.id,...payload});
      const topic='Geometry';
      const lesson=await study('material',{kind:'Video',topic,title:'Shapes',text:'Watch',url:'https://example.org/video.mp4'});
      await assert.rejects(study('open',lesson,learner),AccessDenied);
      await study('publish',lesson);
      await assert.rejects(study('complete',lesson,guardian),AccessDenied);
      await study('complete',lesson,learner);
      await assert.rejects(study('complete',lesson,learner),SetupConflict);
      await assert.rejects(study('list',{studentId:randomUUID()},guardian),AccessDenied);
      await assert.rejects(study('list',{section:randomUUID()}),AccessDenied);
      for(const kind of ['Practice','Assessment']){
        const q=await study('question',{topic,kind,difficulty:'Standard',prompt:'Sides on a triangle?',choices:['3','4'],correct:0,explanation:'Three'});
        const test=await study('test',{topic,kind,title:kind,ids:[q.id]});
        await study('publish',test);
        const view=await study('open',test,learner);
        assert.deepEqual(Object.keys(view.questions[0]).sort(),['choices','prompt']);
        const answer={...test,previous:0,answers:[0]};
        await assert.rejects(study('submit',answer,guardian),AccessDenied);
        const result=await study('submit',answer,learner);
        assert.equal(result.score,1);
        assert.equal(!!result.feedback,kind==='Practice');
        await assert.rejects(study('submit',answer,learner),SetupConflict);
        if(kind==='Practice')await study('submit',{...answer,previous:1},learner);
      }
      const report=await study('list');
      assert.equal(report.progress.find((v:{id:string})=>v.id===row.id).completed,3);
      assert.equal((await study('progress',{student:row.id})).items.filter((v:{attempts:number})=>v.attempts).length,3);
      await assert.rejects(study('progress',{student:row.id},guardian),AccessDenied);
      await assert.rejects(study('progress',{student:randomUUID()}),AccessDenied);
      const own=await study('list',{},guardian);
      assert.deepEqual(own.bank,[]);
      assert.deepEqual(own.progress,[]);
      assert.equal(own.items.length,3);
      assert.equal((await study('list',{studentId:studentIds[0]},guardian)).items[0].attempts,0);
      const seed={topic,choices:['3','4'],difficulty:'Standard',correct:0};
      const dq=await study('question',{...seed,kind:'Diagnostic',prompt:'Baseline'});
      const diagnostic=await study('test',{kind:'Diagnostic',title:'Check',topic,ids:[dq.id]});
      await study('publish',diagnostic);
      const baseline=await study('submit',{...diagnostic,previous:0,answers:[1]},learner);
      assert.equal(baseline.feedback,undefined);
      assert.equal(baseline.path[0].total,1);
      assert.equal(baseline.path[0].resource,lesson.id);
      const pool=[];
      for(let n=0;n<7;n++)pool.push((await study('question',{...seed,kind:'Practice',prompt:'Shape '+n,
        difficulty:n===6?'Foundation':'Standard',correct:n%2})).id);
      const spec={kind:'Adaptive',topic,title:'Practice shapes'};
      await assert.rejects(study('test',{...spec,ids:[dq.id]}),SetupConflict);
      const adaptive=await study('test',{...spec,ids:pool});
      await study('publish',adaptive);
      const round=await study('open',adaptive,learner);
      assert.deepEqual(round.round,[6,0,1,2,3]);
      assert.deepEqual(Object.keys(round.questions[0]).sort(),['choices','prompt']);
      const response={...adaptive,previous:0,answers:[0,0,1,0,1],round:round.round};
      await assert.rejects(study('submit',{...response,round:[0]},learner),SetupConflict);
      await assert.rejects(study('submit',response,guardian),AccessDenied);
      const learned=await study('submit',response,learner);
      assert.equal(learned.score,5);
      assert.equal(learned.path[0].baseline,0);
      assert.equal(learned.path[0].level,'Mastered');
      assert.equal(learned.path[0].practice,adaptive.id);
      await assert.rejects(study('submit',response,learner),SetupConflict);
      assert.equal((await study('open',adaptive,learner)).round[0],4);
      assert.deepEqual((await study('progress',{student:row.id})).path,learned.path);
      assert.deepEqual((await study('list',{},guardian)).path,learned.path);
      assert.deepEqual((await study('list',{studentId:studentIds[0]},guardian)).path,[]);
      const practiceWord=await study('question',{...seed,kind:'Practice',prompt:'How many corners?'});
      const reading={kind:'Reading',topic,title:'Three',text:'Triangles have three corners.',glossary:[{word:'three',meaning:'3'}]};
      await assert.rejects(study('material',{...reading,checks:[dq.id]}),SetupConflict);
      const passage=await study('material',{...reading,checks:[practiceWord.id]});
      await assert.rejects(study('journey',passage,learner),AccessDenied);
      await study('publish',passage);
      const view=await study('journey',passage,learner);
      assert.deepEqual(Object.keys(view.checks[0]).sort(),['choices','prompt']);
      const bookmark={...passage,exercise:'bookmark',revision:0,percent:50};
      await assert.rejects(study('practise',bookmark,guardian),AccessDenied);
      await study('practise',bookmark,learner);
      await assert.rejects(study('practise',bookmark,learner),SetupConflict);
      await study('practise',{...passage,exercise:'check',revision:1,answers:[0]},learner);
      for(let revision=2;revision<5;revision++)
        await study('practise',{...passage,exercise:'spell',revision,spellings:['THREE']},learner);
      await study('practise',{...bookmark,revision:5,percent:100},learner);
      const finished=(await study('journey',passage,guardian)).state;
      assert.equal(finished.mastered,1);
      assert.equal(finished.comprehension,'1 / 1');
      assert.equal((await study('journey',{...passage,studentId:studentIds[0]},guardian)).state.percent,0);
      const reportReading=(await study('progress',{student:row.id})).items.find((i:{id:string})=>i.id===passage.id);
      assert.equal(reportReading.reading.spelling,'1 / 1');
      assert.equal(reportReading.attempts,1);
      await study('archive',passage);
      await assert.rejects(study('journey',passage,learner),AccessDenied);
      const coach={...educator,permissions:[...educator.permissions,'lms.life_skills.manage']};
      const task={title:'Team meeting',topic:'Communication',scenario:'A friend is speaking.',choices:['Listen','Leave','Interrupt'],
        correct:0,task:'Write a reply.',criteria:['Respect','Clarity'],explanation:'Listen before replying.'};
      await assert.rejects(study('skill',task),AccessDenied);
      const life=await study('skill',task,coach);
      await assert.rejects(study('publish',life),AccessDenied);
      await assert.rejects(study('open',life,learner),AccessDenied);
      assert.ok(!(await study('list')).items.some((i:{id:string})=>i.id===life.id));
      await study('publish',life,coach);
      assert.equal((await study('open',life,learner)).correct,undefined);
      await assert.rejects(study('complete',life,learner),AccessDenied);
      const work={...life,choice:0,reflection:'Please tell us more.'};
      await assert.rejects(study('reflect',work,guardian),AccessDenied);
      assert.equal((await study('reflect',work,learner)).correct,0);
      await assert.rejects(study('reflect',work,learner),SetupConflict);
      await assert.rejects(study('pending',life),AccessDenied);
      assert.equal((await study('pending',life,coach)).students[0].id,row.id);
      const target={...life,student:row.id};
      await assert.rejects(study('review',{...life,student:randomUUID()},coach),AccessDenied);
      assert.equal((await study('review',target,coach)).response.reflection,work.reflection);
      const rating={...target,ratings:[2,1],feedback:'Give an example.'};
      await assert.rejects(study('assess',rating,learner),AccessDenied);
      await study('assess',rating,coach);
      await assert.rejects(study('assess',rating,coach),SetupConflict);
      const familyView=(await study('open',life,guardian)).response;
      assert.equal(familyView.reflection,null);
      assert.equal(familyView.feedback,rating.feedback);
      assert.equal((await study('open',{...life,studentId:studentIds[0]},guardian)).response,undefined);
      const editor={...educator,permissions:[...educator.permissions,'lms.portfolio.view','lms.portfolio.manage']};
      const viewer={...guardian,permissions:['lms.view','lms.portfolio.view','lms.portfolio.manage']};
      const student={student:row.id};
      const record={...student,category:'Certificate',title:'Art fair',issuer:'School',description:'Watercolour exhibit',occurred:'2026-10-15'};
      await assert.rejects(study('entry',record,viewer),AccessDenied);
      await assert.rejects(study('portfolio',student,educator),AccessDenied);
      await assert.rejects(study('portfolio',{student:randomUUID()},editor),AccessDenied);
      await assert.rejects(study('entry',{...record,occurred:'2020-01-01'},editor),SetupConflict);
      const draftEntry=await study('entry',record,editor);
      const draftReport=await study('portfolio',student,editor);
      assert.equal(draftReport.entries[0].details.title,record.title);
      assert.equal(draftReport.development[0].skills[0].title,task.title);
      assert.equal(draftReport.development[0].total,1);
      assert.equal((await study('portfolio',student,viewer)).entries.length,0);
      const change={...student,...draftEntry};
      await assert.rejects(study('shareEntry',change,{...editor,profileId:randomUUID()}),SetupConflict);
      await study('shareEntry',change,editor);
      await assert.rejects(study('shareEntry',change,editor),SetupConflict);
      assert.equal((await study('portfolio',student,viewer)).entries[0].state,'Published');
      assert.equal((await study('portfolio',{...student,studentId:studentIds[0]},viewer)).entries.length,0);
      await study('archiveEntry',change,editor);
      assert.equal((await study('portfolio',student,viewer)).entries.length,0);
      await study('archive',life,coach);
      await assert.rejects(study('open',life,learner),AccessDenied);
      await client.query('SAVEPOINT meetings_test');
      await client.query('UPDATE institution_academic_years SET start_date=current_date-10,end_date=current_date+10 WHERE institution_id=$1 AND id=$2',[term.institutionId,term.yearId]);
      {
        const manager={...educator,permissions:['lms.view','lms.groups.view','lms.groups.manage']};
        const observer={...manager,roleCode:'PARENT'};
        const group=(kind:string,name:string)=>study('groupCreate',{kind,name},manager);
        const red=await group('House','Red'),blue=await group('House','Blue');
        const club=await group('Club','Chess'),council=await group('Council','Student council');
        await assert.rejects(group('House','RED'),SetupConflict);
        const join={...student,remove:false,version:null};
        await assert.rejects(study('groupMember',{...join,...red},observer),AccessDenied);
        await assert.rejects(study('groupMember',{...join,...red,student:randomUUID()},manager),AccessDenied);
        await study('groupMember',{...join,...red},manager);
        await assert.rejects(study('groupMember',{...join,...blue},manager),SetupConflict);
        const initial=(await study('groups',{},observer)).members[0];
        await study('groupMember',{...join,...blue,version:initial.version,leadership:'Captain'},manager);
        await study('groupMember',{...join,...club},manager);
        await study('groupMember',{...join,...council,leadership:'President'},manager);
        const ownGroups=await study('groups',{},observer);
        assert.equal(ownGroups.members.length,3);
        assert.deepEqual(ownGroups.students,[]);
        assert.equal(ownGroups.members.find((m:{kind:string})=>m.kind==='House').id,blue.id);
        assert.equal((await study('groups',{studentId:studentIds[0]},observer)).members.length,0);
        const adjust={...red,reason:'Teamwork',delta:5,request:randomUUID()};
        await study('groupPoints',adjust,manager);
        await assert.rejects(study('groupPoints',adjust,manager),SetupConflict);
        const game={title:'Quiz',day:ownGroups.today,houses:[red.id,blue.id]};
        await assert.rejects(study('contestCreate',{...game,houses:[red.id,club.id]},manager),AccessDenied);
        const contest=await study('contestCreate',game,manager);
        const score={...contest,revision:0,scores:[20,10]};
        await study('contestScore',score,manager);
        await assert.rejects(study('contestScore',score,manager),SetupConflict);
        await study('contestScore',{...score,revision:1,scores:[10,15]},manager);
        const board=await study('groups',{},observer);
        assert.deepEqual(board.groups.filter((g:{kind:string})=>g.kind==='House').map((g:{points:number})=>g.points),[15,15]);
        assert.deepEqual(board.ledger,[]);
        const organizer={...editor,permissions:[...editor.permissions,'lms.events.view','lms.events.manage']};
        const applicant={...learner,permissions:['lms.view','lms.events.view','lms.events.register']};
        const sponsor={...viewer,permissions:[...applicant.permissions,'lms.portfolio.view','lms.events.manage']};
        const day=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
        const month=day.slice(0,7);
        const race={kind:'Sports',title:'Relay',description:'Team relay',venue:'Track',capacity:1,consent:true,day,time:'09:00',deadline:day};
        await assert.rejects(study('eventDraft',race,sponsor),AccessDenied);
        const event=await study('eventDraft',race,organizer);
        assert.equal((await study('events',{month},sponsor)).events.length,0);
        await study('eventPublish',event,organizer);
        await assert.rejects(study('eventRoster',event,sponsor),AccessDenied);
        await study('eventRegister',{...event,revision:0,consent:true},applicant);
        assert.equal((await study('events',{month},sponsor)).events[0].status,'Pending');
        assert.equal((await study('events',{month,studentId:studentIds[0]},sponsor)).events[0].status,null);
        await assert.rejects(study('eventRegister',{...event,revision:1},sponsor));
        await study('eventRegister',{...event,revision:1,consent:true},sponsor);
        await assert.rejects(study('eventWithdraw',{...event,revision:2},applicant),AccessDenied);
        await assert.rejects(study('eventRegister',{...event,revision:0,studentId:studentIds[0],consent:true},sponsor),SetupConflict);
        assert.equal((await study('eventRoster',event,organizer)).roster.length,1);
        const result={...event,...student,attended:true,award:'Gold',revision:2};
        await assert.rejects(study('eventResult',result,organizer),SetupConflict);
        await client.query('UPDATE lms_events SET day=current_date-1,deadline=current_date-1 WHERE institution_id=$1 AND id=$2',[term.institutionId,event.id]);
        await study('eventResult',result,organizer);
        await assert.rejects(study('eventResult',result,organizer),SetupConflict);
        assert.equal((await study('portfolio',student,sponsor)).entries.length,2);
        await study('eventResult',{...result,revision:3,award:'Silver'},organizer);
        const corrected=(await study('portfolio',student,sponsor)).entries;
        assert.equal(corrected.length,2);
        assert.ok(corrected.some((e:{details:{title:string}})=>e.details.title==='Silver'));
        await study('eventResult',{...result,revision:4,attended:false,award:''},organizer);
        assert.equal((await study('portfolio',student,sponsor)).entries.length,0);
      }
      const host={...educator,permissions:['lms.view','lms.ptm.manage']};
      const guest={...guardian,permissions:['lms.view','lms.ptm.book']};
      const slot={starts:new Date(Date.now()+86400000).toISOString(),minutes:20,venue:'Room 2'};
      await assert.rejects(study('scheduleMeeting',slot,guest),AccessDenied);
      await assert.rejects(study('meetings',{},learner),AccessDenied);
      const meeting=await study('scheduleMeeting',slot,host);
      await assert.rejects(study('scheduleMeeting',slot,host),SetupConflict);
      const available=(await study('meetings',{},guest)).meetings;
      assert.equal(available[0].id,meeting.id);
      await study('bookMeeting',{...meeting,revision:0},guest);
      await assert.rejects(study('bookMeeting',{...meeting,revision:0},guest),SetupConflict);
      assert.equal((await study('meetings',{studentId:studentIds[0]},guest)).meetings.length,0);
      await assert.rejects(study('cancelMeeting',{...meeting,revision:1,studentId:studentIds[0]},guest),AccessDenied);
      await study('cancelMeeting',{...meeting,revision:1},guest);
      await study('bookMeeting',{...meeting,revision:2},guest);
      const notes={...meeting,revision:3,feedback:'Reads clearly',notes:'Review weekly',goals:[
        {owner:'Student',task:'Read daily',baseline:'5 minutes',target:'15 minutes',due:slot.starts.slice(0,10)}]};
      await assert.rejects(study('finishMeeting',notes,host),SetupConflict);
      await client.query("UPDATE lms_parent_meetings SET starts=now()-interval '10 minutes',ends=now() WHERE institution_id=$1 AND id=$2",[term.institutionId,meeting.id]);
      await assert.rejects(study('finishMeeting',notes,guest),AccessDenied);
      await study('finishMeeting',notes,host);
      const step={...meeting,revision:4,index:0,note:'Reached ten minutes',achieved:false};
      await assert.rejects(study('updateGoal',{...step,achieved:true},guest),AccessDenied);
      await study('updateGoal',step,guest);
      await assert.rejects(study('updateGoal',step,host),SetupConflict);
      await study('updateGoal',{...step,revision:5,note:'Reached fifteen minutes',achieved:true},host);
      const shared=(await study('meetings',{},guest)).meetings[0].summary;
      assert.equal(shared.feedback,notes.feedback);
      assert.equal(shared.history[0][1].achieved,true);
      await client.query('ROLLBACK TO SAVEPOINT meetings_test');
      {
        const requester={...guardian,permissions:['support.ticket.view','support.create','support.update']};
        const clerk={...admin,permissions:['support.ticket.view','support.queue.general','support.update']};
        const manager={...admin,permissions:['support.ticket.view','support.ticket.manage']};
        const help=(action:string,body:object={},user=requester,student=user===requester?row.id:undefined):Promise<any>=>
          helpdesk(client,{...term,student},user,action,body);
        const ticket=await help('create',{title:'Invoice query',department:'General',priority:'Urgent',message:'Please check.'});
        assert.equal((await help('list')).stats.active,1);
        assert.equal((await help('list',{},requester,studentIds[0])).tickets.length,0);
        await assert.rejects(help('detail',ticket,requester,studentIds[0]),AccessDenied);
        await assert.rejects(help('list',{view:'Queue'}),AccessDenied);
        assert.equal((await help('list',{view:'Queue'},clerk)).tickets[0].title,'Invoice query');
        await help('claim',{...ticket,revision:0},clerk);
        await assert.rejects(help('claim',{...ticket,revision:0},clerk),SetupConflict);
        await help('route',{...ticket,revision:1,department:'Finance',message:'Check invoice.'},clerk);
        await assert.rejects(help('detail',ticket,clerk),AccessDenied);
        await help('escalate',{...ticket,revision:2,message:'Still pending.'});
        assert.equal((await help('list',{view:'Escalated'},manager)).stats.escalations,1);
        await help('resolve',{...ticket,revision:3,message:'Corrected.'},manager);
        await help('reopen',{...ticket,revision:4,message:'Still incorrect.'});
        await help('resolve',{...ticket,revision:5,message:'Reissued.'},manager);
        await help('rate',{...ticket,revision:6,rating:5});
        const closed=await help('detail',ticket);
        assert.equal(closed.ticket.state,'Closed');
        assert.equal(closed.history.length,8);
        assert.deepEqual(closed.controls,[]);
        assert.ok(closed.ticket.learner);
        await assert.rejects(helpdesk(client,{...term,campusId:randomUUID()},manager,'detail',ticket),AccessDenied);
        await assert.rejects(helpdesk(client,{...term,institutionId:randomUUID()},manager,'detail',ticket),AccessDenied);
        const overdue=await help('create',{title:'Late ticket',department:'General',priority:'Normal',message:'Delayed.'});
        await client.query("UPDATE support_cases SET due=now()-interval '1 hour' WHERE institution_id=$1 AND id=$2",[term.institutionId,overdue.id]);
        const escalations=await help('list',{view:'Escalated'},manager);
        assert.equal(escalations.stats.total,1);
        assert.equal(escalations.tickets[0].id,overdue.id);
        await assert.rejects(help('rate',{...ticket,revision:7,rating:1}),AccessDenied);
      }
      const pupil={...learner,permissions:[...learner.permissions,'lms.ai_tutor.use']};
      const ask={...lesson,mode:'Hint',doubt:'What is a triangle?'};
      await assert.rejects(study('tutor',ask,learner),AccessDenied);
      await assert.rejects(study('tutor',ask,{...pupil,roleCode:'PARENT'}),AccessDenied);
      await assert.rejects(study('tutor',{...ask,studentId:randomUUID()},pupil),AccessDenied);
      await assert.rejects(study('tutor',{...ask,...diagnostic},pupil),AccessDenied);
      assert.equal((await study('list',{},pupil)).tutor,true);
      assert.equal(typeof await study('tutor',ask,pupil),'function');
      await assert.rejects(study('tutor',ask,pupil),SetupConflict);
      await study('archive',lesson);
      await assert.rejects(study('tutor',ask,pupil),AccessDenied);
      await assert.rejects(study('open',lesson,learner),AccessDenied);
    }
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
    assert.equal((await lib('scan',{barcode:'a1'})).item.id,copy);
    await assert.rejects(circulate(client,{...term,campusId:randomUUID()},librarian,'scan',{manage:true,barcode:'A1'}),SetupConflict);
    await assert.rejects(circulate(client,term,family,'stockStart',{manage:true}),AccessDenied);
    const countId=(await lib('stockStart',{})).id;
    await assert.rejects(lib('stockStart',{}),SetupConflict);
    const countReport=()=>lib('stockReview',{id:countId});
    assert.equal((await countReport()).totals.missing,'1');
    await assert.rejects(lib('stockScan',{id:countId,barcode:'Other',observed:'Found'}),SetupConflict);
    await lib('stockScan',{id:countId,barcode:'a1',observed:'Found'});
    await lib('stockScan',{id:countId,barcode:'a1',observed:'Damaged'});
    assert.equal((await countReport()).totals.scanned,'1');
    assert.equal((await countReport()).totals.discrepancies,'1');
    await lib('stockClose',{id:countId,confirmed:true});
    await assert.rejects(lib('stockScan',{id:countId,barcode:'a1',observed:'Found'}),SetupConflict);
    await lib('policy',{days:7,limit:2,renewals:2,grace:1,rate:100});
    const issue={book,barcode:'A1',kind:'Student',borrower:row.id};
    const loan=(await lib('issue',issue)).id;
    assert.equal((await lib('scan',{barcode:'A1'})).item.loan,loan);
    const issuedCount=(await lib('stockStart',{})).id;
    assert.equal((await lib('stockReview',{id:issuedCount})).totals.missing,'0');
    await lib('stockClose',{id:issuedCount,confirmed:true});
    assert.equal((await lib('list',{tab:'Copies'})).items[0].status,'Issued');
    assert.equal((await reader(row.id,'Catalog')).items[0].available,0);
    assert.equal((await reader(studentIds[0],'Issued')).items.length,0);
    await assert.rejects(lib('status',{id:copy,status:'Lost'}),SetupConflict);
    await lib('renew',{id:loan,due:(await reader(row.id,'Issued')).items[0].due});
    const second={...issue,borrower:studentIds[0]};
    const hold=(await lib('reserve',second)).id;
    assert.equal((await lib('list',{tab:'Waiting'})).items[0].position,'1');
    await client.query("UPDATE feature_flags SET is_enabled=true WHERE scope_type='PRODUCT' AND feature_code='LIBRARY_MANAGEMENT'");
    const waitingJob=await claimLoan(client,term);
    assert.ok(waitingJob&&waitingJob.id===hold);
    await deliverLoan(client,waitingJob,async()=>assert.fail('Copy still issued'));
    assert.equal(await claimLoan(client,term),undefined);
    await assert.rejects(lib('renew',{id:loan,due:(await reader(row.id,'Issued')).items[0].due}),/waiting/);
    await lib('policy',{days:14,limit:2,renewals:1,grace:0,rate:0});
    await assert.rejects(lib('issue',{...issue,borrower:studentIds[1]}),SetupConflict);
    const exit={id:row.id,revision:row.revision,cleared:true,kind:'Withdrawn',reason:'Leaving'};
    await assert.rejects(run('exit',exit,true),/Return library/);
    await client.query(`UPDATE library_loans SET due=(now() AT TIME ZONE 'Asia/Kolkata')::date-4
      WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[term.institutionId,campusId,loan]);
    const overdue=(await lib('list',{tab:'Overdue'})).items[0];
    assert.equal(Number(overdue.estimate),300);
    const lateJob=await claimLoan(client,term);
    assert.ok(lateJob&&lateJob.id===loan);
    await client.query('SAVEPOINT library_disabled');
    await client.query("UPDATE feature_flags SET is_enabled=false WHERE scope_type='PRODUCT' AND feature_code='LIBRARY_MANAGEMENT'");
    await deliverLoan(client,lateJob,async()=>assert.fail('Library disabled'));
    await client.query('ROLLBACK TO SAVEPOINT library_disabled');
    await client.query(`UPDATE auth_accounts SET force_password_change=false WHERE id=$1`,[family.accountId]);
    const targets=await loanProfiles(client,lateJob);
    assert.ok(targets.length,'No library profiles');
    const candidates=await Promise.all(targets.map(t=>recipient(client,{institutionId:term.institutionId,profileId:t.id},'LIBRARY_REMINDER')));
    assert.ok(candidates.some(x=>x?.roleCode==='PARENT'),'No eligible parent: '+candidates.map(x=>x?.roleCode));
    assert.ok((await schedules.wards(term.institutionId,family,client)).some(w=>w.studentId===lateJob.borrower),'No linked ward');
    await deliverLoan(client,lateJob,(c,j,message)=>notifyLoan(c,j,message,async()=>({ok:true as const,
      access:{...family,permissions:['library.view','notifications.view']}})));
    assert.equal(await claimLoan(client,term),undefined);
    const reminders=await client.query(`SELECT payload_json FROM notification_delivery_queue WHERE institution_id=$1
      AND channel='IN_APP' AND payload_json->>'notificationCode'='LIBRARY_REMINDER'`,[term.institutionId]);
    assert.ok(reminders.rowCount,'Library reminder not queued');
    assert.ok((await client.query(`SELECT 1 FROM notification_delivery_queue WHERE institution_id=$1 AND channel='PUSH'
      AND payload_json->>'notificationCode'='LIBRARY_REMINDER'`,[term.institutionId])).rowCount);
    assert.ok(!JSON.stringify(reminders.rows).includes(row.name));
    await lib('return',{id:loan,due:overdue.due});
    const readyJob=await claimLoan(client,term);
    assert.ok(readyJob&&readyJob.id===hold);
    const notices:string[]=[];
    await deliverLoan(client,readyJob,async(_c,_j,message)=>{notices.push(message);});
    assert.match(notices[0],/pickup/);
    assert.equal(await claimLoan(client,term),undefined);
    console.log('Library scans, count closure, resource filters, overdue and pickup reminders passed.');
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
    {
      const leader={...admin,roleCode:'SUPER_ADMIN',isCompanyRole:false,tenantId:term.institutionId,allowedCampusIds:[campusId],
        permissions:['dashboard.executive.view','students.view','exams.report','fees.books.view','fees.report.view']};
      await client.query('SAVEPOINT executive_test');
      {
        await client.query('SAVEPOINT governance_test');
        const s={institutionId:term.institutionId,campusId};
        const manager={...leader,permissions:['governance.view','governance.manage']};
        const user=(await client.query('SELECT id,account_id FROM auth_profiles WHERE institution_id=$1 LIMIT 1',[s.institutionId])).rows[0];
        await client.query("INSERT INTO auth_profile_roles(profile_id,role_id) SELECT $1,id FROM roles WHERE role_code='SUPER_ADMIN' ON CONFLICT DO NOTHING",[user.id]);
        await client.query('UPDATE auth_accounts SET is_active=true,is_locked=false WHERE id=$1',[user.account_id]);
        const run=(op:string,body:object,actor=manager):Promise<any>=>governance(client,actor,s,op,body);
        const viewer={...manager,permissions:['governance.view']};
        const content=Buffer.from('%PDF-1.4 test evidence').toString('base64');
        const old=process.env.GOVERNANCE_DOCUMENT_SECRET;
        process.env.GOVERNANCE_DOCUMENT_SECRET=randomUUID();
        const v={title:'Test registration',authority:'Demo board',kind:'Affiliation',owner:user.id,due:'2027-06-30',file:{mime:'application/pdf',content}};
        await assert.rejects(run('create',v,viewer),AccessDenied);
        const created=await run('create',v);
        const detail=await run('detail',created);
        const event={id:detail.history[0].id};
        assert.equal((await run('file',event)).content,content);
        await assert.rejects(run('file',event,viewer),AccessDenied);
        await assert.rejects(governance(client,manager,{...s,campusId:null},'detail',created),AccessDenied);
        await assert.rejects(governance(client,manager,{...s,institutionId:randomUUID()},'file',event),AccessDenied);
        const job={...s,id:created.id,profileId:user.id,days:5,due:v.due,last_notice:null};
        assert.equal(await remind(client,job,'SUPER_ADMIN'),true);
        assert.equal(await remind(client,{...job,last_notice:'2027-06-23'},'SUPER_ADMIN'),false);
        const renewal={...created,action:'Renew',owner:user.id,due:'2028-06-30',notes:'Approved'};
        await run('update',renewal);
        await assert.rejects(run('update',renewal),SetupConflict);
        assert.equal((await run('detail',created)).history.length,2);
        assert.equal((await run('list',{month:'2028-06'})).stats.open,1);
        await run('update',{...renewal,action:'Close',revision:2});
        const closed=await client.query('SELECT next_check FROM governance_items WHERE institution_id=$1 AND id=$2',[s.institutionId,created.id]);
        assert.equal(closed.rows[0].next_check,null);
        const reviewer={...manager,permissions:[...manager.permissions,'accreditation.view','accreditation.manage']};
        const quality=(op:string,body:object,a=reviewer):Promise<any>=>accreditation(client,a,s,op,body);
        const cycle=await quality('create',{framework:'Local quality',name:'First review',deadline:v.due});
        const indicator={...cycle,revision:1,name:'Completion',domain:'Teaching',weight:2,target:90,owner:user.id};
        await assert.rejects(quality('indicator',indicator,{...reviewer,permissions:['accreditation.view']}),AccessDenied);
        await quality('indicator',indicator);
        await assert.rejects(quality('indicator',indicator),SetupConflict);
        const read=()=>quality('detail',cycle);
        const assessment={...cycle,indicator:(await read()).indicators[0].id,revision:2,notes:'Review',score:70,
          improvement:'Mentor teachers',due:v.due,evidenceId:event.id};
        const independent={...reviewer,permissions:['accreditation.view','accreditation.manage']};
        await assert.rejects(quality('assess',assessment,independent),AccessDenied);
        await assert.rejects(quality('assess',{...assessment,due:undefined}),SetupConflict);
        await quality('assess',assessment);
        const first=await read();
        assert.equal(first.stats.open,1);
        const evidence={id:first.indicators[0].history[0].id};
        assert.equal((await quality('file',evidence)).content,content);
        await assert.rejects(quality('file',evidence,independent),AccessDenied);
        await assert.rejects(accreditation(client,reviewer,{...s,campusId:null},'detail',cycle),AccessDenied);
        await assert.rejects(accreditation(client,reviewer,{...s,institutionId:randomUUID()},'detail',cycle),AccessDenied);
        const decide=(revision:number,decision:string)=>quality('decide',{...cycle,revision,decision,notes:'Quality review'});
        await decide(3,'Submit');
        await assert.rejects(decide(4,'Finalize'),SetupConflict);
        await decide(4,'Return');
        await quality('assess',{...cycle,revision:5,indicator:assessment.indicator,score:94,notes:'Completed mentoring',file:v.file});
        await decide(6,'Submit');
        await decide(7,'Finalize');
        const final=await read();
        assert.equal(final.stats.score,94);
        assert.equal(final.indicators[0].history.length,2);
        assert.equal((await quality('file',{id:final.indicators[0].history[0].id},independent)).content,content);
        await assert.rejects(quality('indicator',{...indicator,revision:8}),SetupConflict);
        if(old===undefined)delete process.env.GOVERNANCE_DOCUMENT_SECRET;
        else process.env.GOVERNANCE_DOCUMENT_SECRET=old;
        await client.query('ROLLBACK TO SAVEPOINT governance_test');
      }
      await client.query("UPDATE feature_flags SET is_enabled=false WHERE scope_type='PRODUCT' AND feature_code='EXAMS_MANAGEMENT'");
      assert.equal((await executive(client,leader,term.institutionId,{yearId})).total.exams,null);
      await client.query("UPDATE feature_flags SET is_enabled=true WHERE scope_type='PRODUCT' AND feature_code='EXAMS_MANAGEMENT'");
      const report=await executive(client,leader,term.institutionId,{yearId},true);
      assert.equal(report.total.fees?.paid,'5000');
      assert.equal(report.total.fees?.balance,'10000');
      assert.ok(report.total.enrollment?.students);
      assert.ok(report.total.exams?.assessed);
      assert.ok(report.total.books);
      assert.equal(report.rows.length,1);
      assert.equal(report.analysis,null);
      assert.deepEqual(report.planning,[]);
      const planner={...leader,permissions:[...leader.permissions,'dashboard.planning.simulate']};
      const option={intake:40,growth:10,retention:95,teacherRatio:25,supportRatio:80,extraSeats:0,opening:1};
      const simulation={institutionId:term.institutionId,campusId,yearId,seats:500,teachers:3,support:1,horizon:3,scenarios:[option,option]};
      const project=(a:typeof leader,input:unknown)=>runPlan(client,a,term.institutionId,input);
      assert.equal((await project(planner,simulation)).baseline,report.total.enrollment?.students);
      await assert.rejects(project(leader,simulation),AccessDenied);
      await assert.rejects(project({...planner,disabledFeatures:new Set(['STRATEGIC_PLANNING'])},simulation),AccessDenied);
      await assert.rejects(project(planner,{...simulation,campusId:randomUUID()}),AccessDenied);
      await assert.rejects(project(planner,{...simulation,institutionId:randomUUID()}),AccessDenied);
      const staffOnly={...planner,permissions:planner.permissions.filter(p=>p!=='fees.books.view')};
      const funded={...option,budget:{receipts:10,teacherCost:10,supportCost:10,perStudent:1,fixed:1,construction:0,additional:0}};
      await assert.rejects(project(staffOnly,{...simulation,scenarios:[funded,funded]}),AccessDenied);
      assert.equal((await project(staffOnly,simulation)).paths[0][0].budget,null);
      const analyst={...leader,permissions:[...leader.permissions,'dashboard.intelligence.view']};
      const analysis=(await executive(client,analyst,term.institutionId,{yearId},true)).analysis;
      assert.ok(analysis);
      assert.ok(analysis.insights.every(i=>i.campus===campusId));
      assert.equal((await executive(client,{...analyst,disabledFeatures:new Set(['EXECUTIVE_INTELLIGENCE'])},
        term.institutionId,{yearId},true)).analysis,null);
      const academic=await executive(client,{...analyst,permissions:['dashboard.executive.view','dashboard.intelligence.view','students.view']},
        term.institutionId,{yearId},true);
      assert.doesNotMatch(JSON.stringify(academic.analysis),/INR|operating|expense|fee collection/i);
      const goal={yearId,campusId,metric:'overdue',goal:5000};
      const manager={...leader,permissions:[...leader.permissions,'dashboard.targets.manage']};
      const save=(body:unknown)=>executive(client,manager,term.institutionId,body,false,true);
      await assert.rejects(executive(client,leader,term.institutionId,goal,false,true),AccessDenied);
      await assert.rejects(save({...goal,campusId:randomUUID()}),AccessDenied);
      await assert.rejects(save({...goal,metric:'passRate',goal:101}));
      assert.equal((await save(goal)).targets.find(t=>t.metric==='overdue')?.goal,5000);
      assert.equal((await save({...goal,goal:0})).targets.find(t=>t.metric==='overdue')?.goal,0);
      const restricted={...manager,permissions:['dashboard.executive.view','dashboard.targets.manage','students.view']};
      await assert.rejects(executive(client,restricted,term.institutionId,goal,false,true),AccessDenied);
      assert.equal((await executive(client,restricted,term.institutionId,{yearId})).targets.some(t=>t.metric==='overdue'),false);
      assert.equal((await save({...goal,goal:null})).targets.some(t=>t.metric==='overdue'),false);
      const subscriber=(await client.query(`SELECT id AS "profileId",account_id AS "accountId" FROM auth_profiles
        WHERE institution_id=$1 AND is_active LIMIT 1`,[term.institutionId])).rows[0];
      const plan={cadence:'daily' as const,hour:0,weekday:1,alerts:true};
      const sub={...plan,...subscriber,institutionId:term.institutionId,lastDigest:null,states:{}};
      await settings(client,term.institutionId,{...leader,...subscriber},plan);
      assert.equal((await settings(client,term.institutionId,subscriber)).alerts,true);
      assert.equal(await recipient(client,{...sub,institutionId:randomUUID()}),undefined);
      const demo={...report,targets:[{campusId,metric:'passRate' as const,goal:100}]};
      demo.rows[0]={...demo.rows[0],exams:{assessed:2,passed:1,average:50,passRate:50}};
      const now=new Date('2026-06-01T03:00:00Z');
      assert.ok(await publish(client,sub,demo,'SUPER_ADMIN',now));
      const state=assess(demo,'2026-06-01');
      assert.deepEqual(Object.values(state),['breach']);
      assert.equal(await publish(client,{...sub,lastDigest:'2026-06-01',states:state},demo,'SUPER_ADMIN',now),false);
      const notices=(await client.query(`SELECT DISTINCT thread_id,profile_id FROM notification_delivery_queue
        WHERE institution_id=$1 AND payload_json->>'notificationCode'='EXECUTIVE_REPORT'`,[term.institutionId])).rows;
      assert.equal(notices.length,1);
      assert.equal(notices[0].profile_id,subscriber.profileId);
      const limited=await executive(client,{...leader,permissions:['dashboard.executive.view','students.view']},term.institutionId,{},true);
      assert.equal(limited.total.fees,null);
      assert.equal(limited.total.books,null);
      assert.equal(limited.total.exams,null);
      await assert.rejects(executive(client,leader,term.institutionId,{yearId,campusId:randomUUID()}),AccessDenied);
      await assert.rejects(executive(client,leader,randomUUID(),{yearId}),AccessDenied);
      await client.query('ROLLBACK TO SAVEPOINT executive_test');
    }
    await assert.rejects(run('exit',{id:row.id,revision:row.revision,cleared:true,kind:'Withdrawn',reason:'Leaving'},true),SetupConflict);
    const request=(await fee('request',{invoice,amount:2000,note:'School award'})).id;
    const review={invoice,request,decision:'Approved',note:'Verified award'};
    await assert.rejects(fee('review',review),SetupConflict);
    const reviewer={...bursar,accountId:account.account_id,profileId:(await client.query(
      'SELECT id FROM auth_profiles WHERE institution_id=$1 AND account_id=$2',[term.institutionId,account.account_id])).rows[0].id};
    await feeAction(client,reviewer,term,'review',review);
    await assert.rejects(feeAction(client,reviewer,term,'review',review),SetupConflict);
    {
      await client.query('SAVEPOINT giving_test');
      const lead={...bursar,permissions:[...bursar.permissions,'giving.view','giving.manage']};
      const give=(op:string,v:object,a=lead):Promise<any>=>giving(client,a,term,op,v);
      const fund=await give('create',{kind:'Scholarship',title:'Access fund',purpose:'Tuition support',goal:10000,deadline:'2099-12-31'});
      const donor=await give('donor',{kind:'Organization',label:'Test foundation'});
      const donation=await give('pledge',{...fund,donor:donor.id,amount:5000});
      const award={...fund,invoice,yearId,amount:3000};
      await assert.rejects(give('award',award),SetupConflict);
      await assert.rejects(giving(client,lead,{...term,campusId:randomUUID()},'detail',fund),AccessDenied);
      await assert.rejects(giving(client,lead,{...term,institutionId:randomUUID()},'detail',fund),AccessDenied);
      const receive={...fund,pledgeId:donation.id,reference:'GIFT001',method:'Bank',amount:5000};
      await assert.rejects(give('receive',receive,{...lead,permissions:['giving.view','giving.manage']}),AccessDenied);
      await give('receive',receive);
      await assert.rejects(give('receive',receive),SetupConflict);
      assert.equal((await give('donors',{})).rows[0].received,'5000');
      assert.equal((await give('contributions',donor)).rows[0].title,'Access fund');
      assert.ok((await give('invoices',{...fund,yearId})).rows.some((r:{id:string})=>r.id===invoice));
      const req=await give('award',award);
      assert.equal((await give('detail',fund)).funds.available,'2000');
      await assert.rejects(give('award',award),SetupConflict);
      await feeAction(client,reviewer,term,'review',{...review,request:req.id,decision:'Rejected'});
      assert.equal((await give('detail',fund)).funds.available,'5000');
      const retry=await give('award',award);
      await feeAction(client,reviewer,term,'review',{...review,request:retry.id});
      assert.equal((await give('detail',fund)).funds.approved,'3000');
      await give('impact',{...fund,day:'2025-01-01',beneficiaries:1,outcome:'Tuition supported'});
      const offline=(await give('receipt',receive)).receipt;
      assert.equal(offline.method,'Bank');
      assert.equal(offline.amount,'5000');
      await assert.rejects(give('receipt',receive,{...lead,permissions:['giving.view','giving.manage']}),AccessDenied);
      assert.equal(await gifts.receipt(client,term,fund.id,donation.id,randomUUID()),undefined);
      const pledgeId=(await give('pledge',{...fund,donor:donor.id,amount:1200})).id;
      const route={merchant:'testschool',mode:'test',fingerprint:'key'};
      const testIntent=await gifts.reserve(client,term,fund.id,pledgeId,null,lead,route);
      assert.ok(testIntent);
      await assert.rejects(give('cancel',{...fund,pledgeId}),SetupConflict);
      await assert.rejects(give('receive',{...receive,amount:1200,pledgeId}),SetupConflict);
      await gifts.apply(client,testIntent,'plink_test','Test paid','pay_test');
      await assert.rejects(give('receipt',{...fund,pledgeId}),AccessDenied);
      const live=await gifts.reserve(client,term,fund.id,pledgeId,null,lead,{...route,mode:'live'});
      assert.ok(live);
      for(let i=0;i<2;i++)assert.equal(await gifts.apply(client,live,'plink_live','Paid','pay_live'),'Paid');
      const online=(await give('receipt',{...fund,pledgeId})).receipt;
      const entries=await client.query(`SELECT debit,credit,amount FROM operating_journal WHERE institution_id=$1
        AND campus_id=$2 AND source IN ($3,$4) ORDER BY amount DESC`,[term.institutionId,term.campusId,offline.number,online.number]);
      assert.deepEqual(entries.rows,[{debit:'Bank',credit:'Donation income',amount:'5000'},
        {debit:'Gateway clearing',credit:'Donation income',amount:'1200'}]);
      const approver={...reviewer,permissions:[...lead.permissions,'fees.refund.approve']};
      const reason='Duplicate contribution';
      await assert.rejects(give('refund',{...receive,reason}),SetupConflict);
      const extra=await give('pledge',{...fund,donor:donor.id,amount:500});
      await give('receive',{...receive,pledgeId:extra.id,amount:500,reference:'TESTREF2'});
      const request={...fund,pledgeId:extra.id,reason};
      const control=(await give('refund',request)).id;
      const approval={...fund,control};
      await assert.rejects(give('refund',request),SetupConflict);
      await assert.rejects(give('approve',approval,{...lead,permissions:approver.permissions}),AccessDenied);
      await assert.rejects(give('approve',approval),AccessDenied);
      assert.equal((await give('detail',fund)).funds.available,'3200');
      await give('approve',approval,approver);
      const payout={...approval,reference:'PAYOUT123'};
      await give('payout',payout);
      await assert.rejects(give('payout',payout),SetupConflict);
      assert.ok((await give('receipt',request)).receipt.refunded);
      const liveControl=await giftControls.request(client,term,fund.id,pledgeId,lead.accountId,reason,'Refund');
      await giftControls.change(client,term,liveControl,approver.accountId,approver.profileId,'Queued');
      const job=await giftControls.claim(client,liveControl);
      assert.ok(job);
      assert.equal(job.payment,'pay_live');
      for(let i=0;i<2;i++)await giftControls.finish(client,job,'Processed','rfnd_test');
      assert.equal((await give('detail',fund)).funds.available,'2000');
      const reversals=await client.query(`SELECT debit,credit,income FROM operating_journal WHERE institution_id=$1 AND campus_id=$2
        AND source LIKE 'REV-GIV-%' AND label='Access fund' ORDER BY amount DESC`,[term.institutionId,term.campusId]);
      assert.deepEqual(reversals.rows,[{debit:'Donation income',credit:'Gateway clearing',income:'-1200'},
        {debit:'Donation income',credit:'Bank',income:'-500'}]);
      const disputed=(await give('pledge',{...fund,donor:donor.id,amount:500})).id;
      const mismatch=await gifts.reserve(client,term,fund.id,disputed,null,lead,route);
      assert.ok(mismatch);
      await gifts.apply(client,mismatch,'plink_dispute','Review');
      const recheck=await give('recheck',{...fund,pledgeId:disputed,reason:'Verify payment'});
      await give('approve',{...fund,control:recheck.id},approver);
      assert.equal((await gifts.reserve(client,term,fund.id,disputed,null,lead))?.status,'Pending');
      const sponsor=await give('create',{kind:'Sponsorship',restriction:'Supplies',title:'School fair',purpose:'Science kits',goal:10000,deadline:'2099-12-31'});
      await assert.rejects(give('publish',sponsor,{...lead,permissions:['giving.view','giving.manage']}),AccessDenied);
      const pub=await guests.publication(client,term,sponsor.id,{publish:true,monthly:true});
      assert.equal((await guests.resolve(client,term.institutionId,pub.code)).id,sponsor.id);
      assert.equal(await guests.resolve(client,randomUUID(),pub.code),undefined);
      const hash=randomUUID();
      const guest=await guests.start(client,term,sponsor.id,hash,{cycles:3,amount:2000,organization:'Demo Co',terms:'Science fair'}, {...route,mode:'live'});
      assert.ok(guest);
      assert.equal(await guests.find(client,randomUUID(),hash),undefined);
      const result={provider:'sub_123',state:'active',done:false,payments:[{source:'inv_A',payment:'pay_A'}]};
      await guests.record(client,guest,result);
      const refreshed=await guests.find(client,term.institutionId,hash);
      assert.ok(refreshed);
      result.payments.push({source:'inv_B',payment:'pay_B'});
      await guests.record(client,refreshed,result);
      await guests.record(client,refreshed,result);
      await guests.record(client,refreshed,{...result,state:'cancelled',done:true});
      await guests.record(client,refreshed,result);
      assert.equal((await guests.find(client,term.institutionId,hash))?.state,'cancelled');
      assert.equal((await guests.receipts(client,guest)).length,2);
      assert.equal((await give('detail',sponsor)).item.received,'4000');
      const bookkeeper={...lead,roleCode:'SUPER_ADMIN',permissions:[...lead.permissions,'fees.books.view','fees.books.manage','fees.books.approve']};
      const checker={...bookkeeper,accountId:reviewer.accountId,profileId:reviewer.profileId};
      const expense={...sponsor,category:'Supplies',vendor:'Lab supplier',amount:3000,bill:'LAB-10',purpose:'Lab supplies'};
      await assert.rejects(give('expense',expense),AccessDenied);
      await assert.rejects(give('expense',{...expense,category:'Food'},bookkeeper),SetupConflict);
      const billId=(await give('expense',expense,bookkeeper)).id;
      const approvalData={...sponsor,billId,decision:'Approved',reason:'Verified purchase'};
      await assert.rejects(give('reviewSpend',approvalData,bookkeeper),SetupConflict);
      await assert.rejects(give('reviewSpend',{...approvalData,...fund},checker),SetupConflict);
      await assert.rejects(give('expense',{...expense,bill:'LAB-11'},bookkeeper),SetupConflict);
      await give('reviewSpend',approvalData,checker);
      const paymentData={...sponsor,billId,method:'Bank',reference:'GIVE-01',amount:1800};
      await give('paySpend',paymentData,bookkeeper);
      const summary=(await give('detail',sponsor)).utilization;
      assert.equal(summary.used,'1800');
      assert.equal(summary.reserved,'1200');
      assert.equal(summary.available,'1000');
      assert.ok(!JSON.stringify(summary).includes('Lab supplier'));
      const firstReceipt=(await guests.receipts(client,guest))[0];
      await assert.rejects(give('refund',{...sponsor,pledgeId:firstReceipt.pledge,reason}),SetupConflict);
      const cert=(await give('certify',sponsor,checker)).id;
      await assert.rejects(give('paySpend',{...paymentData,reference:'GIVE-02'},bookkeeper),SetupConflict);
      await give('paySpend',{...paymentData,amount:1200,reference:'GIVE-02'},bookkeeper);
      assert.equal((await give('certificate',{...sponsor,certificate:cert})).certificate.snapshot.used,'1800');
      await assert.rejects(give('certificate',{...fund,certificate:cert}),AccessDenied);
      const grant={...fund,student:row.id,amount:1500,bill:'GR-101',purpose:'Student support'};
      const grantId=(await give('grant',grant,bookkeeper)).id;
      await assert.rejects(give('award',{...award,amount:600}),SetupConflict);
      await give('reviewSpend',{...approvalData,...fund,billId:grantId},checker);
      await give('paySpend',{...paymentData,...fund,billId:grantId,amount:1500,reference:'GR-PAY'},bookkeeper);
      assert.equal((await give('detail',fund)).utilization.used,'4500');
      const declined=(await give('grant',{...grant,bill:'GR-102',amount:500},bookkeeper)).id;
      await give('reviewSpend',{...approvalData,...fund,billId:declined,decision:'Rejected'},checker);
      assert.equal((await give('detail',fund)).utilization.available,'500');
      assert.equal((await client.query(`SELECT FROM operating_journal WHERE institution_id=$1 AND campus_id=$2
        AND label='School fair' AND credit='Sponsorship income'`,[term.institutionId,term.campusId])).rowCount,2);
      await give('unpublish',sponsor);
      assert.equal(await guests.resolve(client,term.institutionId,pub.code),undefined);
      await give('close',fund);
      await assert.rejects(give('pledge',{...fund,donor:donor.id,amount:100}),SetupConflict);
      await client.query('ROLLBACK TO SAVEPOINT giving_test');
    }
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
    await client.query('SAVEPOINT alumni_test');
    await run('exit',{...key,kind:'Alumni',reason:'Graduated',cleared:true},true);
    {
      const grad={...family,roleCode:'STUDENT',permissions:['alumni.view','alumni.manage']};
      const manager={...admin,permissions:['alumni.view','alumni.manage']};
      const other=(await client.query("INSERT INTO auth_accounts(mobile) VALUES('999'||lpad(floor(random()*10000000)::text,7,'0')) RETURNING id,mobile")).rows[0];
      await client.query('UPDATE students SET student_mobile=$3 WHERE institution_id=$1 AND id=$2',[term.institutionId,studentIds[0],other.mobile]);
      const current={...grad,accountId:other.id};
      const go=(user:typeof grad,action:string,payload:object={}):Promise<any>=>career(client,term,user,action,payload);
      const registration={profession:'Engineer',batch:2024,listed:true,mentor:true};
      await assert.rejects(go(current,'register',registration),AccessDenied);
      const profile=await go(grad,'register',registration);
      await assert.rejects(go(grad,'verify',{...profile,state:'Approved'}),AccessDenied);
      const directory={view:'Directory'};
      assert.equal((await go(current,'list',directory)).rows.length,0);
      assert.equal((await go(manager,'list',{view:'Reviews'})).rows.length,1);
      await go(manager,'verify',{...profile,state:'Approved'});
      {
        const lead={...manager,permissions:['giving.view','giving.manage']};
        const member={...grad,permissions:['giving.view','alumni.view']};
        const fund=await giving(client,lead,term,'create',{kind:'Alumni fund',title:'Library',purpose:'New books',goal:10000,deadline:'2099-12-31'});
        await assert.rejects(giving(client,{...member,accountId:other.id},term,'pledge',{...fund,amount:200}),AccessDenied);
        const gift=await giving(client,member,term,'pledge',{...fund,amount:200});
        const directory=await giving(client,lead,term,'donors',{});
        await assert.rejects(giving(client,lead,term,'pledge',{...fund,donor:directory.rows[0].id,amount:200}),SetupConflict);
        const donor=await giving(client,lead,term,'donor',{kind:'Individual',label:'Private donor'});
        await giving(client,lead,term,'pledge',{...fund,donor:donor.id,amount:100});
        const personal=await giving(client,member,term,'detail',fund);
        assert.equal(personal.pledges.length,1);
        assert.equal(personal.pledges[0].id,gift.id);
        assert.equal(personal.pledges[0].reference,null);
        assert.equal(personal.awards,undefined);
        assert.equal(personal.utilization,undefined);
        await assert.rejects(giving(client,member,term,'certificate',{...fund,certificate:randomUUID()}),AccessDenied);
        await assert.rejects(giving(client,member,term,'donors',{}),AccessDenied);
        await giving(client,member,term,'cancel',{...fund,pledgeId:gift.id});
        const recipient=(await client.query(`INSERT INTO auth_profiles(institution_id,campus_id,account_id,display_name,profile_type)
          VALUES($1,$2,$3,'Graduate','STUDENT') RETURNING id`,[term.institutionId,term.campusId,member.accountId])).rows[0].id;
        await client.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='STUDENT'",[recipient]);
        const nextGift=await giving(client,member,term,'pledge',{...fund,amount:300});
        await giving(client,{...lead,permissions:[...lead.permissions,'fees.collect']},term,'receive',
          {...fund,pledgeId:nextGift.id,amount:300,method:'Cash',reference:'TESTALUMNI'});
        assert.equal((await client.query("SELECT FROM notifications WHERE institution_id=$1 AND profile_id=$2 AND notification_code='GIVING_RECEIPT'",
          [term.institutionId,recipient])).rowCount,1);
        assert.equal((await client.query('SELECT FROM communication_inbox WHERE institution_id=$1 AND profile_id=$2',
          [term.institutionId,recipient])).rowCount,1);
        assert.ok((await giving(client,member,term,'receipt',{pledgeId:nextGift.id})).receipt);
        const donorDetail=await giving(client,member,term,'detail',fund);
        assert.equal(donorDetail.utilization.available,'300');
        assert.equal(donorDetail.spending,undefined);
      }
      assert.equal((await go(current,'list',directory)).rows[0].profession,'Engineer');
      const exchange=await go(current,'request',{...profile,kind:'Mentorship',question:'What should I study?'});
      const network={view:'Network'};
      assert.equal((await go(grad,'list',network)).rows.length,0);
      await go(manager,'respond',{...exchange,state:'Invited'});
      await go(grad,'respond',{...exchange,state:'Moderation',answer:'Practise geometry.'});
      assert.equal((await go(current,'list',network)).rows[0].answer,null);
      await go(manager,'respond',{...exchange,state:'Answered'});
      assert.equal((await go(current,'list',network)).rows[0].answer,'Practise geometry.');
      const internship=await go(manager,'publish',{kind:'Internship',title:'Design',organization:'Studio',deadline:'2099-01-01',description:'Summer internship'});
      await go(manager,'close',internship);
      await assert.rejects(go(current,'apply',{...internship,statement:'Interested'}),SetupConflict);
      await client.query('SAVEPOINT second_graduate');
      await client.query('UPDATE students SET is_active=false WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[term.institutionId,term.campusId,studentIds[0]]);
      await client.query("INSERT INTO student_events(institution_id,campus_id,student_id,kind,details,actor_id) VALUES($1,$2,$3,'Alumni','{}',$4)",
        [term.institutionId,term.campusId,studentIds[0],actor.profileId]);
      const peer=await go(current,'register',registration);
      await go(manager,'verify',{...peer,state:'Approved'});
      const invite=await go(current,'request',{...profile,kind:'Connection'});
      await assert.rejects(go(current,'respond',{...invite,state:'Connected'}),AccessDenied);
      await go(grad,'respond',{...invite,state:'Connected'});
      await go(current,'respond',{...invite,state:'Ended'});
      await client.query('ROLLBACK TO SAVEPOINT second_graduate');
      await go(grad,'visibility',{listed:false,mentor:false});
      assert.equal((await go(current,'list',directory)).rows.length,0);
      const post=await go(manager,'publish',{kind:'Placement',title:'Designer',organization:'Studio',deadline:'2099-01-01',description:'Design work'});
      const application=await go(grad,'apply',{...post,statement:'Interested'});
      await assert.rejects(go(grad,'apply',{...post,statement:'Again'}),SetupConflict);
      assert.equal((await go(current,'list',{view:'Applications'})).rows.length,0);
      await go(manager,'advance',{...application,from:'Applied',to:'Shortlisted'});
      await go(manager,'advance',{...application,from:'Shortlisted',to:'Offered'});
      const acceptance={...application,from:'Offered',to:'Accepted'};
      await assert.rejects(go(current,'advance',acceptance),SetupConflict);
      await go(grad,'advance',acceptance);
      await assert.rejects(go(grad,'advance',acceptance),SetupConflict);
      assert.equal((await go(grad,'list',{view:'Timeline'})).rows[0].details.title,'Designer');
      await assert.rejects(go(manager,'list',{view:'Timeline'}),AccessDenied);
    }
    await client.query('ROLLBACK TO SAVEPOINT alumni_test');
    await client.query('SAVEPOINT auto_transfer');
    await run('documentSettings',{config:{cards:false,bonafide:false,transfer:true,signer:'Principal'}},true);
    const autoExit=await run('exit',{...key,kind:'Withdrawn',reason:'Leaving school',cleared:true},true);
    const issuedTransfers=autoExit.history.filter((event:{kind:string})=>event.kind==='Transfer');
    assert.equal(issuedTransfers.length,1);
    assert.ok(issuedTransfers[0].serial);
    assert.equal(issuedTransfers[0].details.name,row.name);
    await client.query('ROLLBACK TO SAVEPOINT auto_transfer');
    await run('exit',{...key,kind:'Withdrawn',reason:'Leaving school',cleared:true},true);
    await assert.rejects(career(client,term,{...family,roleCode:'STUDENT',permissions:['alumni.view']},'list',{}),AccessDenied);
    const closed=(await run('list',{search:admitted.admission},true)).items[0];
    const tc={id:row.id,revision:closed.revision,kind:'Transfer'};
    const cert=await run('issue',tc,true);
    assert.equal(cert.history.length,6);
    await assert.rejects(run('issue',tc,true),SetupConflict);
    assert.equal((await run('reserve',{id:waiting.id,version:4})).status,'Reserved');
    await run('reject',{id:waiting.id,version:5,reason:'Eligibility'});
    assert.equal((await run('list',{stage:'Rejected'})).items[0].id,waiting.id);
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
  console.log('Import, invitation, subscription, timetable, exams, enrollment, transport, library and fees checks passed');
  }
} finally {
  await client.query('ROLLBACK');
  client.release();
  await db.end();
}
