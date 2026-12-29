import {setup} from '../src/services/year-setup.js';
import {inboxSql} from '../src/repositories/frequent-reads.js';
import {mobileMessage} from '../src/services/firebase-push.js';
import {resolvePreference} from '../src/services/notifications-service.js';
import {dailyWork} from '../src/services/daily-work.js';
import {approvalCounts} from '../src/repositories/daily-work.js';
import {audiencePolicy,saveOptional} from '../src/repositories/notification-eligibility.js';
import {claimRecovery,queueRecovery,settleRecovery} from '../src/repositories/sync-recovery.js';
import {recoveryMessage} from '../src/services/sync-recovery.js';
import {meetings} from '../src/services/parent-meetings.js';
import {claim as claimMeeting} from '../src/repositories/meeting-jobs.js';
import {deliverMeeting,timeline} from '../src/services/meeting-reminders.js';
import {claim as claimSupport} from '../src/repositories/support-jobs.js';
import {deliverSupport,notifySupport,deliverHome,deliverTeacher} from '../src/services/support-reminders.js';
import {evidence as supportEvidence} from '../src/repositories/early-support.js';
import {execute as planning} from '../src/services/planning.js';
import {plusDays} from '../src/services/schedule-rules.js';
import {generate} from '../src/services/timetable-generator.js';
import {recommendCover} from '../src/services/teacher-cover.js';
import {emptySchedule} from '../src/services/schedule-rules.js';
import {readPlan,savePlan} from '../src/services/timetable.js';
import {availability,load,references} from '../src/repositories/timetable.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pins,savePins} from '../src/repositories/navigation.js';
import {workspace} from '../src/services/dashboard.js';
import {navigationInput} from '../src/services/navigation.js';
import {converse} from '../src/services/family.js';
import {env} from '../src/config.js';
import {db} from '../src/db.js';
import {provision} from '../src/repositories/onboarding.js';
import {schoolSchema,starters} from '../src/services/onboarding.js';
import {execute} from '../src/services/enrollment.js';
import {guest} from '../src/services/admission-portal.js';
import {claim as claimCRM} from '../src/repositories/admissions-crm.js';
import {handle as handleCRM} from '../src/services/admissions-crm.js';
import {feeAction} from '../src/services/manual-fees.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

assert.equal(env.NODE_ENV,'development');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(env.DATABASE_URL).hostname));
const c=await db.connect();
try{
  await c.query('BEGIN');
  const sql=await readFile('sql/migrations/162_academic_year_setup.sql','utf8');
  await c.query(sql);await c.query(sql);
  const migration=await readFile('sql/migrations/163_timetable_generation.sql','utf8');
  await c.query(migration);await c.query(migration);
  const coverMigration=await readFile('sql/migrations/164_timetable_cover.sql','utf8');
  await c.query(coverMigration);await c.query(coverMigration);
  const continuity=await readFile('sql/migrations/165_academic_continuity.sql','utf8');
  await c.query(continuity);await c.query(continuity);
  const interventions=await readFile('sql/migrations/166_student_interventions.sql','utf8');
  await c.query(interventions);await c.query(interventions);
  const riskSql=await readFile('sql/migrations/167_early_support.sql','utf8');
  await c.query(riskSql);await c.query(riskSql);
  const supportSql=await readFile('sql/migrations/168_student_support.sql','utf8');
  await c.query(supportSql);await c.query(supportSql);
  const automationSql=await readFile('sql/migrations/169_support_automation.sql','utf8');
  await c.query(automationSql);await c.query(automationSql);
  const homeSql=await readFile('sql/migrations/170_parent_engagement.sql','utf8');
  await c.query(homeSql);await c.query(homeSql);
  const monitoringSql=await readFile('sql/migrations/171_engagement_monitoring.sql','utf8');
  await c.query(monitoringSql);await c.query(monitoringSql);
  const ptmSql=await readFile('sql/migrations/172_intervention_meetings.sql','utf8');
  await c.query(ptmSql);await c.query(ptmSql);
  const clockSql=await readFile('sql/migrations/173_meeting_automation.sql','utf8');
  await c.query(clockSql);await c.query(clockSql);
  const signals=await readFile('sql/migrations/174_sync_recovery.sql','utf8');
  await c.query(signals);await c.query(signals);
  const intakeSql=await readFile('sql/migrations/175_admission_portal.sql','utf8');
  await c.query(intakeSql);await c.query(intakeSql);
  const crmSql=await readFile('sql/migrations/176_admissions_crm.sql','utf8');
  await c.query(crmSql);await c.query(crmSql);
  const docSql=await readFile('sql/migrations/177_student_documents.sql','utf8');
  await c.query(docSql);await c.query(docSql);
  const actor=(await c.query('SELECT account_id AS "accountId",id AS "profileId" FROM auth_profiles LIMIT 1')).rows[0];
  const requestId=randomUUID();
  const school=schoolSchema.parse({requestId,name:requestId,shortName:'Test',address:'Test',city:'Test',
    state:'Test',pin:'500001',adminName:'Admin',mobile:'9995552221',template:'PRIMARY',classes:Array.from({length:5},(_,i)=>({name:'Class '+(i+1),sections:[{code:'A'}]})),startDate:'2026-04-01',endDate:'2027-03-31'});
  const {job}=await provision(c,actor,school,starters[1],requestId.slice(0,8),null,randomUUID());
  // This rollback fixture also exercises learning support, finance and public admissions.
  await c.query('UPDATE institutions SET core_defaults=false WHERE id=$1',[job.institutionId]);
  const campusId=(await c.query('SELECT campus_id FROM onboarding_jobs WHERE id=$1',[requestId])).rows[0].campus_id;
  const scope={institutionId:job.institutionId,campusId,mode:'lifecycle' as const};
  const a:TenantAccessProfile={...actor,tenantId:scope.institutionId,campusId,roleCode:'PRINCIPAL',disabledFeatures:new Set(),
    allowedCampusIds:[campusId],permissions:['academics.manage','students.promote','fees.plan.manage','fees.collect','fees.credit.manage']};
  const run=(action:Parameters<typeof execute>[3],body:object):Promise<any>=>execute(c,a,scope,action,body);
  const original=(await run('list',{})).sections;
  const from=original[0];
  await c.query("UPDATE campus_course_sections SET section_title='Sunflower' WHERE id=$1 AND campus_id=$2",[from.id,campusId]);
  const year=(await c.query(`INSERT INTO institution_academic_years(institution_id,year_code,display_name,start_date,end_date)
    VALUES($1,'2027','Next','2027-04-01','2028-03-31') RETURNING id`,[scope.institutionId])).rows[0].id;

  const s={institutionId:scope.institutionId,campusId,source:from.year,target:year,teachers:true,fees:true};
  await assert.rejects(setup(c,{...a,permissions:['academics.manage']},s),/unavailable/);
  await assert.rejects(setup(c,a,{...s,campusId:randomUUID()}),/unavailable/);
  await assert.rejects(setup(c,a,{...s,institutionId:randomUUID()}),/unavailable/);
  const stale=await setup(c,a,s);
  const staff=(await c.query(`INSERT INTO staff(institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
    VALUES($1,$2,'Teacher','Test Teacher',gen_random_uuid()::text) RETURNING id`,[scope.institutionId,campusId])).rows[0].id;
  await c.query("INSERT INTO staff_employment(staff_id,staff_category) VALUES($1,'TEACHING')",[staff]);
  const subject=(await c.query("INSERT INTO institution_subjects(institution_id,subject_name) VALUES($1,'Setup test') RETURNING id",[scope.institutionId])).rows[0].id;
  await c.query('INSERT INTO institution_course_subject_map(institution_id,course_id,institution_subject_id) VALUES($1,$2,$3)',[scope.institutionId,from.courseId,subject]);
  await c.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,staff_id,institution_subject_id,software_role_id,valid_from)
    SELECT $1,$2,$3,$4,id,'2026-04-01' FROM software_class_assignment_roles WHERE role_code='SUBJECT_TEACHER'`,[scope.institutionId,from.id,staff,subject]);
  await c.query(`INSERT INTO staff_teaching_assignments(campus_course_section_id,staff_id,institution_subject_id,valid_from)
    VALUES($1,$2,$3,'2026-04-01')`,[from.id,staff,subject]);
  await assert.rejects(setup(c,a,s),/Ineligible teacher/);
  await c.query("UPDATE staff_employment SET employment_status='ACTIVE' WHERE staff_id=$1",[staff]);
  await feeAction(c,a,{...scope,yearId:from.year},'plan',{name:'Tuition',cycle:'Monthly',count:3,
    due:'2026-06-01',components:[{name:'Tuition',amount:15000}]});
  await assert.rejects(setup(c,a,s,stale.id),/changed/);
  const preview=await setup(c,a,s);
  assert.equal(preview.summary?.plans.length,4);
  assert.equal(preview.summary?.plans[0].due,'2027-06-01');
  assert.ok((await setup(c,a,s,preview.id)).completed);
  assert.ok((await setup(c,a,s,preview.id)).completed);
  await assert.rejects(setup(c,a,s),/already completed/);
  const copied=(await run('list',{})).sections.filter((x:any)=>x.year===year);
  assert.equal(copied.length,original.length);
  assert.ok(copied.every((x:any)=>!x.used&&!x.current));
  const section=copied.find((x:any)=>x.courseId===from.courseId&&x.label===from.label);
  assert.deepEqual((await c.query('SELECT section_code,section_title FROM campus_course_sections WHERE campus_id=$1 AND id=$2',
    [campusId,section.id])).rows,[{section_code:'A',section_title:'Sunflower'}]);
  for(const table of ['staff_teaching_assignments','class_section_staff_assignments']){
    assert.equal((await c.query(`SELECT FROM ${table} WHERE campus_course_section_id=$1 AND staff_id=$2
      AND institution_subject_id=$3 AND valid_from='2027-04-01' AND valid_to='2028-03-31'`,[section.id,staff,subject])).rowCount,1);
  }
  assert.equal((await c.query(`SELECT p.id FROM fee_plans p JOIN fee_plans root ON root.id=p.parent_id AND root.year_id=p.year_id
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.year_id=$3`,[scope.institutionId,campusId,year])).rowCount,3);
  const term={institutionId:scope.institutionId,campusId,yearId:year};
  const manager={...a,permissions:['timetable.manage']};
  const settings={targets:[{section:section.id,subject,count:4}],rooms:['Room 1'],daily:1,weekly:5,
    periods:[{start:'09:00',end:'09:45'}]};
  const plan=emptySchedule();
  const row=await load(c,term);
  const result=generate(plan,row,await references(c,term),await availability(c,term),settings);
  assert.equal(result.additions.length,4);
  assert.ok(result.additions.every(x=>x.teacher===staff));
  plan.slots=result.additions;
  const input={...term,manage:true,notify:false,plan,version:0,settings};
  assert.equal(await savePlan(c,manager,input,false),1);
  await assert.rejects(savePlan(c,manager,input,false),/changed/);
  const saved=await readPlan(term,manager,true,row.start,undefined,c);
  assert.deepEqual(saved.settings,settings);
  assert.equal(saved.publishedVersion,null);
  assert.equal(await savePlan(c,manager,{...input,version:1},true),2);
  assert.ok(!('settings' in (await load(c,term)).published));
  const substitute=(await c.query(`INSERT INTO staff(institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
    VALUES($1,$2,'Cover','Cover Teacher',gen_random_uuid()::text) RETURNING id`,[scope.institutionId,campusId])).rows[0].id;
  await c.query("INSERT INTO staff_employment(staff_id,staff_category,employment_status) VALUES($1,'TEACHING','ACTIVE')",[substitute]);
  const recipients:string[]=[];
  for(const [i,teacher] of [staff,substitute].entries()){
    const phone='999555228'+i;
    await c.query('INSERT INTO staff_contacts(staff_id,mobile_primary) VALUES($1,$2)',[teacher,phone]);
    const account=(await c.query("INSERT INTO auth_accounts(mobile,password_hash) VALUES($1,'test') RETURNING id",[phone])).rows[0].id;
    const profile=(await c.query(`INSERT INTO auth_profiles(institution_id,campus_id,account_id,display_name,profile_type)
      VALUES($1,$2,$3,'Teacher','STAFF') RETURNING id`,[scope.institutionId,campusId,account])).rows[0].id;
    recipients.push(profile);
    await c.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='TEACHER'",[profile]);
    await c.query(`INSERT INTO notification_device_tokens(institution_id,account_id,profile_id,platform,token)
      VALUES($1,$2,$3,'ANDROID',$4)`,[scope.institutionId,account,profile,randomUUID()]);
  }
  const date='2027-04-05';
  await c.query(`INSERT INTO staff_leave_requests(institution_id,staff_id,leave_type,from_date,to_date,total_days,reason,status,created_by,updated_by)
    VALUES($1,$2,'CASUAL',$3,$3,1,'Test','APPROVED',$4,$4)`,[scope.institutionId,staff,date,actor.accountId]);
  const previewCover=recommendCover(plan,row,await references(c,term),await availability(c,term),date,date,settings);
  assert.equal(previewCover.changes[0].teacher,substitute);
  plan.cover.push({date,slot:previewCover.changes[0].slot,teacher:substitute});
  const queued=async()=> (await c.query(`SELECT channel FROM notification_delivery_queue WHERE institution_id=$1
    AND payload_json->>'notificationCode'='TIMETABLE_COVER' ORDER BY channel`,[scope.institutionId])).rows.map(x=>x.channel);
  await savePlan(c,manager,{...input,version:2},false);
  assert.deepEqual(await queued(),[]);
  await savePlan(c,manager,{...input,version:3},true);
  assert.deepEqual(await queued(),['IN_APP','IN_APP','PUSH','PUSH']);
  await savePlan(c,manager,{...input,version:4},true);
  assert.equal((await queued()).length,4);
  await c.query(`INSERT INTO user_notification_preferences(account_id,profile_id,notification_code,is_enabled)
    SELECT account_id,id,'TIMETABLE_COVER',false FROM auth_profiles WHERE institution_id=$1 AND id=$2`,[scope.institutionId,recipients[0]]);
  await c.query("UPDATE staff_leave_requests SET status='CANCELLED' WHERE institution_id=$1 AND staff_id=$2",[scope.institutionId,staff]);
  await savePlan(c,manager,{...input,plan:{...plan,cover:[]},version:5},true);
  assert.equal((await queued()).length,8);
  assert.equal((await c.query('SELECT FROM communication_inbox WHERE institution_id=$1 AND profile_id=$2',[scope.institutionId,recipients[0]])).rowCount,2);
  console.log('Leave, cover, draft silence, targeted notifications and repeat publication passed.');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const yesterday=plusDays(today,-1);
  await c.query(`UPDATE institution_academic_years SET start_date=$3,end_date=$4 WHERE institution_id=$1 AND id=$2`,
    [scope.institutionId,from.year,plusDays(today,-30),plusDays(today,30)]);
  const planner={...a,permissions:['planning.view','planning.manage']};
  const teach=(op:Parameters<typeof planning>[3],body:object,user=planner):Promise<any>=>
    planning(c,{...scope,yearId:from.year},user,op,{section:from.id,subject,...body});
  const unit=(await teach('unit',{title:'Fractions',objective:'Halves',target:1,due:yesterday})).id;
  await teach('publish',{id:unit,version:1});
  const lesson={unit,teacher:staff,topic:'Halves',activity:'Compare',day:yesterday,period:1};
  const id=(await teach('lesson',lesson)).id;
  const miss={id,version:1,reason:'Closure'};
  await assert.rejects(teach('miss',miss,{...planner,permissions:['planning.view']}),/unavailable/);
  await assert.rejects(teach('miss',{...miss,section:randomUUID()}),/unavailable/);
  await teach('miss',miss);
  await assert.rejects(teach('miss',miss),/changed/);
  const retry={id,version:2,teacher:staff,day:today,period:2,activity:'Fold paper'};
  await assert.rejects(teach('recover',{...retry,day:yesterday}),/later period/);
  const first=(await teach('recover',retry)).id;
  await assert.rejects(teach('recover',retry),/changed/);
  await c.query('SAVEPOINT duplicate_recovery');
  await assert.rejects(teach('recover',{...retry,version:3,period:3}),{code:'23505',constraint:'planning_one_recovery'});
  await c.query('ROLLBACK TO duplicate_recovery');
  assert.equal((await teach('list',{})).coverage.percent,0);
  await teach('cancel',{id:first,version:1});
  const second=(await teach('recover',{...retry,version:3})).id;
  await teach('complete',{id:second,version:1,reflection:'Taught'});
  const teacherAccount=(await c.query('SELECT account_id FROM auth_profiles WHERE institution_id=$1 AND id=$2',
    [scope.institutionId,recipients[0]])).rows[0].account_id;
  const instructor={...a,accountId:teacherAccount,profileId:recipients[0],roleCode:'TEACHER',permissions:['planning.teach','planning.view']};
  assert.equal((await dailyWork(c,instructor,scope.institutionId,campusId))[0]?.topic,'Halves');
  assert.deepEqual(await dailyWork(c,instructor,scope.institutionId,randomUUID()),[]);
  assert.deepEqual(await dailyWork(c,{...instructor,roleCode:'DRIVER'},scope.institutionId),[]);
  await approvalCounts(c,scope.institutionId,[campusId],true);
  const owner={institutionId:scope.institutionId,profileId:recipients[0],accountId:teacherAccount};
  await saveOptional(c,owner,new Map([['CIRCULAR_POSTED',false]]));
  const eligible=await audiencePolicy(scope.institutionId,'SOS_ALERT',recipients,campusId,c);
  assert.equal(eligible?.rows.length,2);
  assert.equal((await audiencePolicy(randomUUID(),'SOS_ALERT',recipients,null,c))?.rows.length,0);
  await c.query('SAVEPOINT notification_denial');
  await c.query(`INSERT INTO auth_account_permission_overrides(institution_id,account_id,permission_id,effect)
    SELECT $1,$2,id,'ALLOW' FROM rbac_permissions WHERE permission_code='timetable.view'`,[scope.institutionId,teacherAccount]);
  assert.equal((await audiencePolicy(scope.institutionId,'TIMETABLE_COVER',[owner.profileId],campusId,c))?.rows.length,1);
  await c.query(`INSERT INTO rbac_institution_role_permissions(institution_id,role_id,permission_id,is_allowed)
    SELECT $1,r.id,p.id,false FROM roles r CROSS JOIN rbac_permissions p
    WHERE r.role_code='TEACHER' AND p.permission_code='timetable.view'
    ON CONFLICT(institution_id,role_id,permission_id) DO UPDATE SET is_allowed=false,is_active=true`,[scope.institutionId]);
  assert.equal((await audiencePolicy(scope.institutionId,'TIMETABLE_COVER',[owner.profileId],campusId,c))?.rows.length,0);
  await c.query('ROLLBACK TO notification_denial');
  console.log('Daily lesson, campus isolation and notification audience checks passed.');
  const learning={id:second,version:2,assessed:10,support:3,note:'Practise halves'};
  await assert.rejects(teach('checkpoint',{...learning,support:11}));
  await teach('checkpoint',learning);
  await assert.rejects(teach('checkpoint',learning),/changed/);
  await teach('checkpoint',{...learning,version:3,support:0,note:'Follow-up complete'});
  const view=await teach('list',{});
  assert.equal(view.coverage.percent,100);
  assert.equal(view.lessons.find((l:any)=>l.id===id).recovery,'Completed');
  assert.deepEqual(view.lessons.find((l:any)=>l.id===second).checks.map((x:any)=>x.support),[0,3]);
  assert.deepEqual((await teach('list',{},{...planner,permissions:['planning.view']})).lessons,[]);
  console.log('Continuity scope, missed lessons, cancelled recovery, coverage and learning checks passed.');
  env.STUDENT_PII_SECRET=randomUUID();
  const student=(await c.query(`INSERT INTO students(institution_id,campus_id,student_unique_id,first_name,full_name,admission_number)
    VALUES($1,$2,gen_random_uuid()::text,'Test','Test Learner','GG60') RETURNING id`,[scope.institutionId,campusId])).rows[0].id;
  await c.query(`INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,
    campus_course_offering_id,campus_course_section_id,roll_number,is_current,is_active)
    VALUES($1,$2,$3,$4,$5,$6,$7,'60',true,true)`,[student,scope.institutionId,campusId,from.year,from.courseId,from.offering,from.id]);
  const accountId=(await c.query("INSERT INTO auth_accounts(mobile,password_hash) VALUES('9995552241','test') RETURNING id")).rows[0].id;
  await c.query(`INSERT INTO student_parents(student_id,parent_type,first_name,full_name,mobile_number)
    VALUES($1,'FATHER','Parent','Test Parent','9995552241')`,[student]);
  const profileId=(await c.query(`INSERT INTO auth_profiles(institution_id,campus_id,account_id,display_name,profile_type)
    VALUES($1,$2,$3,'Parent','PARENT') RETURNING id`,[scope.institutionId,campusId,accountId])).rows[0].id;
  await c.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='PARENT'",[profileId]);
  const parent={...planner,roleCode:'PARENT',permissions:['planning.view'],accountId,profileId};
  {
    const owner={tenantId:scope.institutionId,campusId,accountId,profileId};
    const keys=['homework_parent','attendance_parent'];
    assert.ok(await savePins(c,owner,keys));
    assert.deepEqual(await pins(owner,c),keys);
    for(const field of ['accountId','profileId','campusId','tenantId']){
      const other={...owner,[field]:randomUUID()};
      assert.deepEqual(await pins(other,c),[]);
      assert.equal(await savePins(c,other,[]),false);
    }
    assert.deepEqual(await pins(owner,c),keys);
    for(const invalid of [['home','home'],['../outside'],['a','b','c','d','e','f']]){
      assert.equal(navigationInput.safeParse({institutionId:scope.institutionId,campusId,profileId,pins:invalid}).success,false);
    }
    console.log('Navigation persistence, validation and scope isolation passed.');
    const permissions=['dashboard.view','transport.view','fees.report.view','fees.view','students.view','attendance.view',
      'library.manage','homework.view','planning.view','planning.teach','notifications.view'];
    const start={...parent,permissions};
    const home=(user:TenantAccessProfile,action:Parameters<typeof workspace>[2]='landing',input:object={}):Promise<any>=>
      workspace(c,user,action,{institutionId:scope.institutionId,profileId:user.profileId,...input});
    const admin={...start,roleCode:'SUPER_ADMIN',permissions:[...permissions,'dashboard.manage']};
    const crew={...start,roleCode:'ATTENDANT'};
    const result=await home(crew);
    assert.deepEqual(Object.keys(result.data),['routes']);
    assert.ok(!result.available.actions.includes('fees_collections'));
    await assert.rejects(home(crew,'assignments'),/unavailable/);
    await assert.rejects(home(crew,'personal',{revision:'default',layout:{widgets:['fees'],actions:[]}}),/unavailable/);
    await assert.rejects(home(admin,'landing',{institutionId:randomUUID()}),/unavailable/);
    await assert.rejects(home(start,'landing',{studentId:randomUUID()}),/unavailable/);
    assert.deepEqual(Object.keys((await home(start)).data),['homework','fees']);
    assert.ok((await home(admin)).data.students.count>0);
    assert.ok((await home({...start,roleCode:'LIBRARIAN'})).data.library);
    assert.ok((await home({...start,roleCode:'TEACHER'})).data.lessons);
    const assignment={roleCode:'ATTENDANT',layout:{widgets:['routes'],actions:['transport']},campusId:null};
    await assert.rejects(home(admin,'assign',{...assignment,campusId:randomUUID()}),/unavailable/);
    await home(admin,'assign',assignment);
    const school=await home(crew);
    assert.deepEqual(school.current,assignment.layout);
    await home(crew,'personal',{revision:school.revision,layout:{widgets:[],actions:['transport']}});
    assert.deepEqual((await home(crew)).current.widgets,[]);
    await home(admin,'assign',{...assignment,campusId,layout:{widgets:['inbox'],actions:[]}});
    assert.deepEqual((await home(crew)).current.widgets,['inbox']);
    await assert.rejects(home(crew,'personal',{revision:school.revision,layout:null}),/changed/);
    await home(admin,'assign',{...assignment,campusId,layout:null});
    await home(crew,'personal',{revision:school.revision,layout:null});
    assert.deepEqual((await home(crew)).current,assignment.layout);
    assert.deepEqual((await home({...crew,disabledFeatures:new Set(['TRANSPORT_MANAGEMENT'])})).current.widgets,[]);
    console.log('Dashboard role scope, summaries, assignments, personal overrides and reset passed.');
  }
  const support={student,topic:'Halves',goal:'Compare fractions',baseline:40,target:80,due:today};
  await assert.rejects(teach('intervene',{...support,studentId:student},parent),/unavailable/);
  await assert.rejects(teach('interventions',{student:randomUUID()}),/enrolled/);
  const created=await teach('intervene',support);
  assert.equal(created.notified,1);
  const change={student,id:created.id,version:1};
  await c.query('SAVEPOINT duplicate_topic');
  await assert.rejects(teach('intervene',support),{code:'23505',constraint:'intervention_open_topic'});
  await c.query('ROLLBACK TO duplicate_topic');
  await assert.rejects(teach('resolve',change),/target/);
  await teach('remedial',{...change,teacher:staff,period:2,day:today,activity:'Fold paper'});
  await assert.rejects(teach('review',{...change,score:85,feedback:'Ready'}),/changed/);
  const familyPlan=async()=> (await teach('interventions',{studentId:student},parent)).plans[0];
  await assert.rejects(teach('interventions',{studentId:student,student:randomUUID()},parent),/selected/);
  const shared=await familyPlan();
  assert.equal(shared.details.goal,support.goal);
  await teach('review',{...change,version:2,lesson:shared.lessons[0].id,score:85,feedback:'Ready'});
  await c.query(`UPDATE staff_employment SET designation_id=(SELECT id FROM product_designations WHERE designation_code='COUNSELOR')
    WHERE staff_id=ANY($1::uuid[])`,[[staff,substitute]]);
  const advisor={...planner,permissions:['planning.view'],roleCode:'TEACHER',profileId:recipients[0]};
  const nextAdvisor={...advisor,profileId:recipients[1]};
  const task={id:created.id,note:'Confidential context'};
  const board=async(user=planner)=> (await teach('supportBoard',{filter:'All'},user)).board;
  await assert.rejects(board(parent),/unavailable/);
  assert.equal((await board()).unassigned,1);
  assert.equal((await board()).improved,1);
  assert.equal((await board()).reached,1);
  assert.equal((await board(advisor)).total,0);
  await assert.rejects(teach('supportCase',task,advisor),/unavailable/);
  await assert.rejects(teach('coordinate',{...task,version:3,operation:'assign',owner:randomUUID(),due:today}),/counsellor/);
  await teach('coordinate',{...task,version:3,operation:'assign',owner:staff,due:today});
  assert.equal((await board(advisor)).items[0].latest,85);
  await assert.rejects(teach('resolve',{...change,version:4}),/follow-ups/);
  await teach('coordinate',{...task,version:4,operation:'escalate'},advisor);
  assert.equal((await board()).escalated,1);
  await assert.rejects(teach('coordinate',{...task,version:5,operation:'clear'},advisor),/unavailable/);
  await teach('coordinate',{...task,version:5,operation:'assign',owner:substitute,due:today});
  await assert.rejects(teach('supportCase',task,advisor),/unavailable/);
  await assert.rejects(teach('coordinate',{...task,version:5,operation:'followup'},nextAdvisor),/changed/);
  await teach('coordinate',{...task,version:6,operation:'followup'},nextAdvisor);
  await assert.rejects(teach('resolve',{...change,version:7}),/follow-ups/);
  await teach('coordinate',{...task,version:7,operation:'clear'});
  assert.equal((await teach('supportCase',task,nextAdvisor)).history.length,5);
  await teach('resolve',{...change,version:8});
  assert.equal((await board()).achieved,1);
  console.log('Support dashboard, reassignment, escalation, follow-up and closure passed.');
  const resultPlan=await familyPlan();
  assert.ok(resultPlan.closed);
  assert.doesNotMatch(JSON.stringify(resultPlan),/Confidential context/);
  assert.equal(resultPlan.reviews[0].score,85);
  assert.equal(resultPlan.lessons[0].state,'Completed');
  const notices=await c.query(`SELECT payload_json FROM notification_delivery_queue WHERE institution_id=$1 AND profile_id=$2
    AND payload_json->>'notificationCode'='LEARNING_SUPPORT'`,[scope.institutionId,profileId]);
  assert.equal(notices.rowCount,4);
  assert.doesNotMatch(JSON.stringify(notices.rows),/Halves|Learner|85%/);
  console.log('Student interventions, linked parent, version, closure and notification checks passed.');
  await assert.rejects(teach('risk',{studentId:student},parent),/unavailable/);
  await assert.rejects(teach('risk',{section:randomUUID()}),/unavailable/);
  await assert.rejects(teach('observe',{student:randomUUID(),area:'Participation',day:today,outcome:'Independent'}),/enrolled/);
  const observation={student,area:'Participation',day:today,outcome:'Needs support'};
  await teach('observe',observation);
  await c.query('SAVEPOINT duplicate_observation');
  await assert.rejects(teach('observe',observation),{code:'23505'});
  await c.query('ROLLBACK TO duplicate_observation');
  await teach('observe',{...observation,day:yesterday});
  await teach('observe',{...observation,day:plusDays(today,-2),outcome:'Independent'});
  const report=await teach('risk',{});
  assert.deepEqual(report.sources,['Behaviour']);
  assert.equal(report.reviews[0].count,1);
  const context={institutionId:scope.institutionId,campusId,yearId:from.year,section:from.id,subject};
  const params=[scope.institutionId,campusId,from.year,from.id,subject];
  await c.query(`WITH sessions AS (INSERT INTO attendance_sessions(institution_id,campus_id,academic_year_id,
    campus_course_section_id,attendance_date) SELECT $1,$2,$3,$4,$5::date-i FROM generate_series(0,5) i RETURNING id,attendance_date)
    INSERT INTO attendance_entries(institution_id,session_id,student_id,status)
    SELECT $1,id,$6,CASE WHEN attendance_date=$5 THEN 'LEAVE' ELSE 'ABSENT' END FROM sessions`,[...params.slice(0,4),today,student]);
  await c.query(`INSERT INTO exam_cycles(institution_id,campus_id,academic_year_id,section_id,id,version,state,data)
    VALUES($1,$2,$3,$4,gen_random_uuid(),1,'Published',$5)`,[...params.slice(0,4),
    {papers:[{subject,date:today,max:50,marks:{[student]:25}},{subject,date:today,max:50,marks:{[student]:'Exempt'}}]}]);
  await c.query(`WITH item AS (INSERT INTO lms_items(institution_id,campus_id,year_id,section,subject,
    kind,title,topic,body,state,author) VALUES($1,$2,$3,$4,$5,'Assessment','Test','Test','{}','Published',$6) RETURNING id)
    INSERT INTO lms_results(institution_id,campus_id,year_id,section,subject,item,student,attempt,score,total)
    SELECT $1,$2,$3,$4,$5,id,$7,1,2,5 FROM item`,[...params,actor.profileId,student]);
  await c.query(`WITH task AS (INSERT INTO homework(institution_id,campus_id,academic_year_id,section_id,subject_id,course_id,title,due_at)
    VALUES($1,$2,$3,$4,$5,$6,'Test',now()-interval '1 day') RETURNING id)
    INSERT INTO homework_submissions(homework_id,student_id,attempt_number) SELECT id,$7,1 FROM task`,[...params,from.courseId,student]);
  const metrics=await supportEvidence(c,context,[student],['Attendance','Exams','Assessments','Homework','Behaviour'],
    plusDays(today,-30),today,plusDays(today,-27));
  assert.deepEqual(metrics.map(m=>[m.source,m.score,m.total]),[['Attendance',0,5],['Exams',50,1],['Assessments',40,1],
    ['Homework',100,1],['Behaviour',33,3]]);
  console.log('Early support sources, staff scope, limited permissions and observations passed.');
  await assert.rejects(teach('balance',{due:today},advisor),/unavailable/);
  const open=(await teach('intervene',{...support,topic:'Review halves'})).id;
  const previewBalance=await teach('balance',{due:today});
  assert.equal(previewBalance.assignments[0].id,open);
  await assert.rejects(teach('balance',{due:today,confirm:'0'.repeat(64)}),/changed/);
  await teach('balance',{due:today,confirm:previewBalance.fingerprint});
  const messages:string[]=[];
  const simulate:NonNullable<Parameters<typeof deliverSupport>[2]>=async(_c,_j,management,stage)=>{
    messages.push(management?'management':String(stage));return 1;
  };
  const jobScope={...scope,yearId:from.year};
  const processCase=async()=>{
    const job=await claimSupport(c,jobScope);
    assert.equal(job?.id,open);
    await deliverSupport(c,job!,simulate);
  };
  await processCase();
  assert.deepEqual(messages,['today']);
  assert.equal(await claimSupport(c,jobScope),undefined);
  await c.query('UPDATE planning_interventions SET next_followup=$3 WHERE institution_id=$1 AND id=$2',[scope.institutionId,open,yesterday]);
  await processCase();
  assert.deepEqual(messages,['today','overdue','management']);
  assert.equal((await board()).escalated,1);
  assert.equal((await teach('supportCase',{id:open})).history[0].actor,'Automatic escalation');
  await teach('coordinate',{...task,id:open,operation:'clear',version:3});
  assert.equal(await claimSupport(c,jobScope),undefined);
  await teach('coordinate',{...task,id:open,operation:'schedule',version:4,due:plusDays(today,1)});
  await processCase();
  assert.deepEqual(messages,['today','overdue','management','tomorrow']);
  const leadAccount=(await c.query(`INSERT INTO auth_accounts(mobile,password_hash,force_password_change)
    VALUES('9995552288','test',false) RETURNING id`)).rows[0].id;
  const leadProfile=(await c.query(`INSERT INTO auth_profiles(institution_id,campus_id,account_id,display_name,profile_type)
    VALUES($1,$2,$3,'Lead','STAFF') RETURNING id`,[scope.institutionId,campusId,leadAccount])).rows[0].id;
  await c.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='PRINCIPAL'",[leadProfile]);
  await c.query(`UPDATE auth_accounts SET force_password_change=false WHERE id IN
    (SELECT account_id FROM auth_profiles WHERE institution_id=$1 AND id=ANY($2::uuid[]))`,[scope.institutionId,recipients]);
  const syntheticJob={...jobScope,id:open,owner:staff,due:today,last:null,escalated:false,notified:false,today};
  const mockAccess=async()=>({ok:true as const,access:{...planner,permissions:[...planner.permissions,'notifications.view']}});
  assert.equal(await notifySupport(c,syntheticJob,false,'today',mockAccess),1);
  assert.ok(await notifySupport(c,syntheticJob,true,'overdue',mockAccess));
  const alerts=await c.query(`SELECT profile_id,channel FROM notification_delivery_queue WHERE institution_id=$1
    AND payload_json->>'notificationCode' IN ('SUPPORT_FOLLOWUP','SUPPORT_ESCALATION')`,[scope.institutionId]);
  assert.ok(alerts.rows.some(x=>x.profile_id===leadProfile&&x.channel==='IN_APP'));
  assert.ok(alerts.rows.some(x=>x.profile_id===recipients[0]&&x.channel==='PUSH'));
  assert.ok(!alerts.rows.some(x=>x.profile_id===profileId));
  console.log('Balancing, scheduling, automatic escalation, acknowledgement and reminder deduplication passed.');
  const homeId=(await teach('intervene',{...support,topic:'Home'})).id;
  const response={id:homeId,studentId:student,version:1};
  const homeRead=async()=> (await teach('interventions',{studentId:student},parent)).plans.find((p:any)=>p.id===homeId);
  const triggerHome=async()=>{
    await c.query('UPDATE intervention_home SET next_check=now() WHERE institution_id=$1 AND plan=$2 AND next_check IS NOT NULL',[scope.institutionId,homeId]);
    const j=await claimSupport(c,jobScope,true);
    assert.ok(j&&j.id===homeId);
    return deliverHome(c,j);
  };
  await assert.rejects(teach('acknowledge',{...response,student}),/unavailable/);
  await assert.rejects(teach('acknowledge',{...response,studentId:randomUUID()},parent));
  assert.equal(await triggerHome(),1);
  assert.equal(await claimSupport(c,jobScope,true),undefined);
  await teach('acknowledge',response,parent);
  assert.equal(await triggerHome(),0);
  await assert.rejects(teach('acknowledge',{...response,version:2},parent),/already/i);
  const assign={id:homeId,student,instructions:'Compare two fractions',due:today,version:2};
  await assert.rejects(teach('homePractice',{...assign,studentId:student},parent));
  await teach('homePractice',assign);
  assert.equal(await triggerHome(),1);
  const practice=(await homeRead()).practice[0];
  assert.equal(practice.note,assign.instructions);
  await assert.rejects(teach('practiceDone',{...response,version:3,task:randomUUID()},parent),/pending/);
  await teach('practiceDone',{...response,version:3,task:practice.id},parent);
  await teach('parentFeedback',{...response,version:4,feedback:'Private comment'},parent);
  const staffRead=(await teach('interventions',{student})).plans.find((p:any)=>p.id===homeId);
  assert.equal(staffRead.feedback[0].note,'Private comment');
  assert.equal(staffRead.ack.length,1);
  assert.ok(staffRead.practice[0].finished);
  await teach('homePractice',{...assign,version:5});
  const pendingTask=(await homeRead()).practice.find((t:any)=>!t.finished);
  await teach('withdrawPractice',{student,id:homeId,version:6,task:pendingTask.id});
  assert.ok((await homeRead()).practice.some((t:any)=>t.withdrawn));
  console.log('Parent acknowledgement, home practice, reminders, feedback and withdrawal passed.');
  {
  const teacherAccess=async()=>({ok:true as const,access:{...planner,roleCode:'TEACHER',
    permissions:['planning.view','planning.teach','notifications.view']}});
  const triggerTeacher=async(id:string)=>{
    await c.query('UPDATE intervention_home SET teacher_check=now() WHERE institution_id=$1 AND plan=$2 AND teacher_check IS NOT NULL',[scope.institutionId,id]);
    const j=await claimSupport(c,jobScope,'teacher');
    assert.ok(j&&j.id===id);
    const sent=await deliverTeacher(c,j,teacherAccess);
    assert.equal(await claimSupport(c,jobScope,'teacher'),undefined);
    return sent;
  };
  assert.equal(await triggerTeacher(homeId),0);
  const watch=(await teach('intervene',{...support,topic:'Monitor'})).id;
  const metrics=async()=> (await teach('interventions',{})).monitoring.find((r:any)=>r.plan===watch);
  assert.equal((await metrics()).expected,1);
  assert.equal(await triggerTeacher(watch),1);
  assert.equal((await metrics()).pending,true);
  await assert.rejects(teach('contacted',{studentId:student,id:watch,version:1},parent));
  await teach('contacted',{student,id:watch,version:1});
  assert.equal((await metrics()).pending,false);
  assert.equal((await metrics()).received,0);
  await teach('homePractice',{...assign,id:watch,version:2});
  await c.query("UPDATE intervention_home SET due=$3 WHERE institution_id=$1 AND plan=$2 AND kind='practice'",[scope.institutionId,watch,yesterday]);
  assert.equal((await metrics()).overdue,1);
  await c.query(`INSERT INTO user_notification_preferences(account_id,profile_id,notification_code,is_enabled)
    SELECT account_id,id,'HOME_FOLLOWUP',false FROM auth_profiles WHERE institution_id=$1 AND id=$2`,[scope.institutionId,recipients[0]]);
  assert.equal(await triggerTeacher(watch),1);
  assert.equal((await metrics()).pending,true);
  const view=await teach('interventions',{studentId:student},parent);
  assert.equal(view.monitoring,undefined);
  await teach('practiceDone',{studentId:student,id:watch,version:3,task:view.plans.find((p:any)=>p.id===watch).practice[0].id},parent);
  assert.equal((await metrics()).late,1);
  assert.equal((await metrics()).pending,false);
  await c.query('UPDATE planning_interventions SET due=$3 WHERE institution_id=$1 AND id=$2',[scope.institutionId,watch,yesterday]);
  const teacherAccount=(await c.query('SELECT account_id FROM auth_profiles WHERE institution_id=$1 AND id=$2',[scope.institutionId,recipients[0]])).rows[0].account_id;
  const host={...advisor,accountId:teacherAccount,permissions:['planning.view','lms.view','lms.ptm.manage']};
  const meetingGuest={...parent,permissions:['planning.view','lms.view','lms.ptm.book']};
  const meet=(op:string,body:object,child?:string,enabled=true):Promise<any>=>meetings(c,{...jobScope,section:from.id,subject},
    child?meetingGuest:host,op,body,child,[staff],{start:yesterday,end:plusDays(today,3)},enabled);
  assert.ok((await meet('meetings',{})).requests.some((r:any)=>r.id===watch));
  const offer={plan:watch,venue:'Office',minutes:20,starts:new Date(Date.now()+3600000).toISOString()};
  await assert.rejects(meet('scheduleMeeting',offer,undefined,false));
  const appointment=(await meet('scheduleMeeting',offer)).id;
  await assert.rejects(meet('scheduleMeeting',offer));
  const other=randomUUID();
  assert.equal((await meet('meetings',{},other)).meetings.length,0);
  assert.equal((await meet('meetings',{},student,false)).meetings.length,0);
  assert.equal((await meet('meetings',{},student)).meetings[0].topic,'Monitor');
  const booking={id:appointment,revision:0};
  await assert.rejects(meet('bookMeeting',booking,other));
  await meet('bookMeeting',booking,student);
  await assert.rejects(meet('bookMeeting',booking,student));
  await c.query("UPDATE lms_parent_meetings SET starts=now()-interval '1 minute',ends=now() WHERE institution_id=$1 AND id=$2",[scope.institutionId,appointment]);
  const minutes={id:appointment,revision:1,feedback:'Good',notes:'Read daily'};
  await assert.rejects(meet('finishMeeting',{...minutes,goals:[]}));
  await meet('finishMeeting',{...minutes,goals:[{task:'Read',owner:'Parent',baseline:'One',target:'Two',due:today}]});
  const update={id:appointment,revision:2,index:0,note:'Done',achieved:true};
  await assert.rejects(meet('updateGoal',update));
  await assert.rejects(meet('agreeMeeting',update,other));
  await meet('agreeMeeting',update,student);
  await meet('updateGoal',{...update,revision:3});
  assert.ok((await meet('meetings',{},student)).meetings[0].agreed);
  assert.ok(!(await meet('meetings',{})).requests.some((r:any)=>r.id===watch));
  const regular=(await meet('scheduleMeeting',{...offer,plan:undefined})).id;
  assert.equal((await meet('meetings',{},other)).meetings.length,1);
  const access=async (_:unknown,ctx:{accountId:string})=>{
    const person=ctx.accountId===accountId?meetingGuest:host;
    return {ok:true as const,access:{...person,tenantId:scope.institutionId,permissions:[...person.permissions,'notifications.view']}};
  };
  await c.query('UPDATE auth_accounts SET force_password_change=false WHERE id=$1',[accountId]);
  await meet('bookMeeting',{id:regular,revision:0},student);
  const runClock=async()=>{
    const j=await claimMeeting(c,jobScope);
    assert.ok(j);
    await deliverMeeting(c,j,access);
    return j;
  };
  const finished=await runClock();
  assert.equal(finished.id,regular);
  const completedJob=await runClock();
  assert.deepEqual(timeline(completedJob).events,[]);
  const overdue={...completedJob,now:new Date(+completedJob.now+2*86400000),summary:{goals:[{due:today}],history:[[]]}};
  assert.deepEqual(timeline(overdue).events,['late:0']);
  assert.deepEqual(timeline({...finished,now:new Date(+finished.starts-3600000),milestones:['hour']}).events,[]);
  assert.deepEqual(timeline({...overdue,now:new Date(today+'T08:00:00+05:30')}).events,['due:0']);
  assert.deepEqual(timeline({...overdue,milestones:['late:0']}).events,[]);
  assert.equal(await claimMeeting(c,jobScope),undefined);
  const alertsCount=async()=>Number((await c.query("SELECT count(*) FROM notification_delivery_queue WHERE institution_id=$1 AND channel='IN_APP' AND payload_json->>'notificationCode'='PTM_REMINDER'",[scope.institutionId])).rows[0].count);
  assert.equal(await alertsCount(),2);
  const miss={id:regular,revision:1};
  await assert.rejects(meet('missMeeting',miss));
  await c.query("UPDATE lms_parent_meetings SET starts=now()-interval '60 minutes',ends=now()-interval '40 minutes' WHERE institution_id=$1 AND id=$2",[scope.institutionId,regular]);
  await runClock();
  assert.equal(await alertsCount(),3);
  await assert.rejects(meet('missMeeting',miss,student));
  await meet('missMeeting',miss);
  await runClock();
  const repl=(await meet('scheduleMeeting',{...offer,plan:undefined,starts:new Date(Date.now()+10800000).toISOString()})).id;
  await c.query('UPDATE lms_parent_meetings SET check_at=now() WHERE institution_id=$1 AND id=$2',[scope.institutionId,regular]);
  await runClock();
  assert.equal((await meet('meetings',{},other)).meetings.length,0);
  const nextSlot=(await meet('meetings',{},student)).meetings.find((r:any)=>r.id===repl);
  assert.ok(nextSlot.replacement);
  await assert.rejects(meet('bookMeeting',{id:repl,revision:nextSlot.revision},other));
  await meet('bookMeeting',{id:repl,revision:nextSlot.revision},student);
  assert.equal((await runClock()).id,repl);
  assert.equal(await claimMeeting(c,jobScope),undefined);
  console.log('Reminders, missed confirmation, retry, restricted replacement and deadline milestones passed.');
  const tenant=scope.institutionId;
  await c.query(`UPDATE notification_device_tokens SET device_meta_json='{"syncRecovery":1}'
    WHERE institution_id=$1 AND profile_id=$2`,[tenant,recipients[0]]);
  const signalAt=new Date();
  assert.equal(await queueRecovery('OTHER',signalAt,c,tenant),0);
  assert.equal(await queueRecovery('LOCAL',signalAt,c,tenant),1);
  assert.equal(await queueRecovery('LOCAL',signalAt,c,tenant),0);
  const dueNow=()=>c.query('UPDATE sync_recovery_outbox SET due=now() WHERE institution_id=$1',[tenant]);
  await dueNow();
  assert.deepEqual(await claimRecovery('LOCAL',c,randomUUID()),[]);
  const batch=await claimRecovery('LOCAL',c,tenant);
  assert.equal(batch.length,1);
  assert.deepEqual(await claimRecovery('LOCAL',c,tenant),[]);
  const payload=recoveryMessage(batch.map(b=>b.token));
  assert.deepEqual(payload.data,{gg_sync:'recover-v1'});
  assert.equal(payload.notification,undefined);
  assert.equal(payload.apns?.payload.aps.contentAvailable,true);
  assert.equal(payload.android?.priority,'normal');
  await settleRecovery(batch,[false],c);
  await dueNow();
  const retryBatch=await claimRecovery('LOCAL',c,tenant);
  assert.equal(retryBatch[0].attempts,2);
  await settleRecovery(retryBatch,[true],c);
  await dueNow();
  assert.deepEqual(await claimRecovery('LOCAL',c,tenant),[]);
  console.log('Silent recovery routing, legacy exclusion, deduplication, retry and settlement passed.');
  const admissions={...scope,mode:'admissions' as const};
  const registrar={...a,permissions:['admissions.manage','admissions.approve','fees.plan.manage']};
  const staffAction=(op:Parameters<typeof execute>[3],body:object):Promise<any>=>execute(c,registrar,admissions,op,body);
  const targetSection={section:from.id};
  const config=await staffAction('portal',targetSection);
  assert.ok(config.plans.length);
  const published=await staffAction('publish',{...targetSection,amount:0,plan:config.plans[0].id,open:true});
  const track={...scope,portal:published.id,key:randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','')};
  const applicant={...track,amount:0,first:'New',last:'Applicant',parent:'Guardian',relation:'Mother',mobile:'9990001243',
    dob:'2020-01-02',gender:'OTHER',previous:'',declared:true};
  await guest(c,'apply',applicant);
  await assert.rejects(guest(c,'apply',applicant),/exists/);
  await assert.rejects(guest(c,'status',{...track,campusId:randomUUID()}),/unavailable/);
  await assert.rejects(guest(c,'status',{...track,key:'0'.repeat(64)}),/unavailable/);
  const state=():Promise<any>=>guest(c,'status',track);
  const applicationId=(await state()).id;
  const change=(op:Parameters<typeof execute>[3],version:number,fields={})=>staffAction(op,{id:applicationId,version,...fields});
  await c.query('SAVEPOINT proofCheck');
  const sample=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(100),Buffer.from([255,217])]).toString('base64');
  await guest(c,'upload',{...track,kind:'birth',image:sample});
  assert.deepEqual((await state()).files,['birth']);
  assert.equal((await change('proofs',3)).files[0].image,sample);
  await assert.rejects(execute(c,{...registrar,roleCode:'PARENT'},admissions,'proofs',{id:applicationId,version:3}),/unavailable/);
  await c.query('UPDATE admission_intakes SET amount=500 WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3',
    [scope.institutionId,campusId,applicationId]);
  await assert.rejects(change('exempt',3,{reason:'Direct admission'}),/payment/);
  await c.query('ROLLBACK TO SAVEPOINT proofCheck');
  await change('schedule',2,{kind:'Written',at:new Date(Date.now()-60000).toISOString(),venue:'Hall',maximum:100,pass:40});
  await change('score',3,{marks:91});
  assert.equal((await staffAction('merit',targetSection)).rows[0].percent,'91.00');
  await change('reserve',4);
  await change('verify',5,{birth:'Verified',guardian:'Verified',school:'Not required',confirmed:true,mobile:applicant.mobile});
  await change('offer',6,{days:7});
  await assert.rejects(change('approve',7),/acceptance/);
  await guest(c,'accept',track);
  await assert.rejects(guest(c,'accept',track),/expired/);
  const issuer={...registrar,permissions:['certificates.manage']};
  const docs=(op:Parameters<typeof execute>[3],body:object):Promise<any>=>execute(c,issuer,scope,op,body);
  await assert.rejects(run('documentSettings',{}),/unavailable/);
  await assert.rejects(execute(c,{...issuer,roleCode:'PARENT'},scope,'documentSettings',{}),/unavailable/);
  assert.equal((await docs('documentSettings',{})).config.cards,false);
  await docs('documentSettings',{config:{cards:true,bonafide:true,transfer:true,signer:'Principal'}});
  const admittedStudent=await change('approve',8,{roll:'NEW69',plan:'Configured',delivery:'NONE'});
  const issuedStudent=(await docs('list',{search:admittedStudent.admission})).items[0];
  const docHistory=async()=> (await docs('history',{id:issuedStudent.id})).history as {id:string;kind:string}[];
  const issued=await docHistory();
  assert.ok(issued.some(x=>x.kind==='Bonafide'));
  const reference=issued.find(x=>x.kind==='ID Card')!.id;
  const card=(await docs('documentRead',{reference})).document;
  assert.equal(card.details.roll,'NEW69');
  assert.equal(card.details.signer,'Principal');
  assert.match(card.qr,/^data:image\/png;base64,/);
  await assert.rejects(execute(c,issuer,{...scope,campusId:randomUUID()},'documentVerify',{reference}),/unavailable/);
  const batchArgs={...targetSection,kind:'ID Card',ids:[issuedStudent.id]};
  assert.equal((await docs('documentBatch',batchArgs)).documents[0].id,reference);
  await assert.rejects(docs('documentBatch',{...batchArgs,ids:[issuedStudent.id,issuedStudent.id]}));
  await docs('documentRevoke',{reference,reason:'Lost'});
  assert.equal((await docs('documentVerify',{reference})).document.state,'Revoked');
  await assert.rejects(docs('documentRead',{reference}),/revoked/);
  const replacement=(await docs('documentBatch',batchArgs)).documents[0];
  assert.notEqual(replacement.serial,card.serial);
  assert.equal((await docs('documentVerify',{reference:replacement.id})).document.name,issuedStudent.name);
  console.log('Document automation, access, QR, reprint, revocation and replacement passed.');
  assert.equal((await state()).invoiced,true);
  assert.equal((await state()).status,'Admitted');
  console.log('Public intake, isolation, merit, offer acceptance, enrollment and billing passed.');
  await assert.rejects(execute(c,{...registrar,roleCode:'PARENT'},admissions,'crm',{}),/unavailable/);
  const crmBoard=(filter='Open')=>staffAction('crm',{filter});
  const saved={...applicant,first:'Saved',key:'c'.repeat(64)};
  await guest(c,'save',saved);
  const incomplete=(await crmBoard('Incomplete')).items[0];
  assert.equal(incomplete.status,'Enquiry');
  const call={id:incomplete.id,version:incomplete.version,advisor:null,callback:new Date(Date.now()+3600000).toISOString(),outcome:'Called',note:'Call again'};
  await staffAction('followUp',call);
  await assert.rejects(staffAction('followUp',call),/changed/);
  assert.equal((await staffAction('crmHistory',{...call,version:2})).history[0].note,'Call again');
  await guest(c,'resume',saved);
  await assert.rejects(guest(c,'resume',saved),/already/);
  assert.equal((await crmBoard('Incomplete')).items.length,0);
  const usedSeats=(await staffAction('list',{})).sections.find((x:{id:string})=>x.id===from.id).used;
  await staffAction('capacity',{...targetSection,seats:usedSeats+1});
  const savedAction=(op:Parameters<typeof execute>[3],version:number,fields={})=>staffAction(op,{id:incomplete.id,version,...fields});
  await savedAction('exempt',3,{reason:'Direct admission'});
  await savedAction('reserve',4);
  await savedAction('verify',5,{birth:'Verified',guardian:'Verified',school:'Not required',confirmed:true,mobile:saved.mobile});
  await savedAction('offer',6,{days:2});
  for(const firstName of ['Alpha','Beta']){
    const {id}=await staffAction('enquire',{...targetSection,...applicant,first:firstName,source:'Telephone'});
    await staffAction('apply',{...applicant,id,version:1});
    await staffAction('exempt',{id,version:2,reason:'Direct admission'});
    assert.equal((await staffAction('reserve',{id,version:3})).status,'Waiting');
  }
  const drainCRM=async()=>{
    for(let n=0;n<15;n++){
      const j=await claimCRM(c,scope);
      if(!j)return;
      await handleCRM(c,j);
    }
    assert.fail('CRM worker did not settle');
  };
  await staffAction('crmSettings',{automate:true});
  const expireOffer=()=>c.query("UPDATE admission_intakes SET expires=now()-interval '1 minute' WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3",
    [scope.institutionId,campusId,incomplete.id]);
  await c.query('SAVEPOINT accepted_offer');
  await guest(c,'accept',saved);
  await expireOffer();await drainCRM();
  assert.equal((await crmBoard('Accepted')).items.length,1);
  await c.query('ROLLBACK TO SAVEPOINT accepted_offer');
  await expireOffer();await drainCRM();await drainCRM();
  assert.equal((await guest(c,'status',saved) as {status:string}).status,'Cancelled');
  assert.equal((await crmBoard('Waiting')).items.length,1);
  assert.equal((await crmBoard('Documents')).items.length,1);
  assert.equal((await crmBoard()).metrics.admitted,'1');
  await execute(c,{...registrar,profileId:leadProfile,accountId:leadAccount},admissions,'crmSettings',{join:true});
  const crmAccess=async()=>({ok:true as const,access:{...registrar,profileId:leadProfile,permissions:['admissions.manage','notifications.view']}});
  const callbackId=(await staffAction('enquire',{...targetSection,...applicant,first:'Callback',source:'Referral'})).id;
  await c.query(`UPDATE admission_requests SET callback=now()-interval '25 hours',crm_check=now()-interval '1 day'
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[scope.institutionId,campusId,callbackId]);
  const dueJob=await claimCRM(c,scope);
  assert.ok(dueJob&&dueJob.id===callbackId);
  await handleCRM(c,dueJob,crmAccess);
  const escalations=await crmBoard('Escalated');
  assert.equal(escalations.items[0].advisor,leadProfile);
  await handleCRM(c,{...dueJob,advisor:leadProfile,reminded:true,escalated:true},crmAccess);
  const reminders=await c.query(`SELECT payload_json FROM notification_delivery_queue WHERE institution_id=$1
    AND profile_id=$2 AND channel='IN_APP' AND payload_json->>'notificationCode'='ADMISSIONS_CRM'`,[scope.institutionId,leadProfile]);
  assert.equal(reminders.rowCount,2);
  assert.ok(!JSON.stringify(reminders.rows).includes(applicant.mobile));
  console.log('Counsellor assignment, due reminder and escalation deduplication passed.');
  console.log('CRM save/resume, callbacks, access, expiry, acceptance protection and limited waitlist promotion passed.');
  {
    const permissions=['communication.view','communication.family','communication.family.group'];
    const teacher={...parent,roleCode:'TEACHER',profileId:recipients[0],accountId:teacherAccount,permissions};
    const guardian={...parent,permissions};
    for(const code of ['DIRECT_MESSAGE','HOMEWORK_POSTED','FEE_REMINDER','STUDENT_ABSENT_ALERT','SOS_ALERT','GENERAL_ANNOUNCEMENT','CIRCULAR_POSTED']){
      const catalog=(await c.query('SELECT * FROM notification_catalog WHERE notification_code=$1',[code])).rows[0];
      const context={institutionId:scope.institutionId,roleCode:'PARENT'};
      const off=new Map([[code,false]]);
      const optional=['GENERAL_ANNOUNCEMENT','CIRCULAR_POSTED'].includes(code);
      assert.equal(resolvePreference(catalog,context,[],[],[],off).enabled,!optional,code);
      const blocked={notification_code:code,role_code:'PARENT',policy_mode:'MANDATORY_OFF' as const,default_enabled_override:null};
      assert.equal(resolvePreference(catalog,context,[],[blocked],[],off,'important').enabled,false);
      if(code==='CIRCULAR_POSTED')assert.equal(resolvePreference(catalog,context,[],[],[],off,'important').enabled,true);
    }
    const deep_link='notifications_communication.html?view=messages';
    const push=mobileMessage({channel:'PUSH',notificationId:randomUUID(),institutionId:scope.institutionId,
      recipient:{profileId,displayName:'Sensitive Name'},title:'Sensitive Title',body:'Sensitive Body',priority:'NORMAL',
      payloadJson:{notificationCode:'DIRECT_MESSAGE',deep_link,messageId:randomUUID(),threadId:randomUUID()}},[]);
    assert.equal(push.android?.notification?.channelId,'gg_messages');
    assert.equal(push.android?.notification?.tag,'gg.chat.'+push.data?.messageId);
    assert.equal(push.data?.deep_link,deep_link);
    assert(!JSON.stringify(push).includes('Sensitive'));
    const chat=(user:typeof guardian,op:Parameters<typeof converse>[3],args:object={}):Promise<any>=>converse(c,scope,user,op,args);
    const {rooms}=await chat(guardian,'rooms');
    const room=rooms.find((r:any)=>!r.group).room;
    const group=rooms.find((r:any)=>r.group).room;
    await assert.rejects(chat(parent,'rooms'),/unavailable/);
    await assert.rejects(chat({...guardian,tenantId:randomUUID()},'rooms'),/unavailable/);
    await assert.rejects(chat({...teacher,profileId:recipients[1]},'history',{room}),/unavailable/);
    await assert.rejects(chat(guardian,'send',{room:group,text:'blocked'}),/unavailable/);
    await chat(teacher,'discussion',{room:group,replies:true});
    await chat(guardian,'send',{room:group,text:'Thank you'});
    const file={mime:'application/pdf',data:Buffer.from('%PDF-1.7').toString('base64')};
    await assert.rejects(chat(teacher,'send',{room,text:'invalid',file:{...file,data:'AAAA'}}));
    await chat(guardian,'preferences',{direct:false,groups:true});
    const count=async()=> (await c.query('SELECT count(*) FROM notification_delivery_queue WHERE institution_id=$1 AND profile_id=$2',[scope.institutionId,profileId])).rows[0].count;
    const previous=await count();
    const {id}=await chat(teacher,'send',{room,text:'Private',file});
    assert.ok(Number(await count())>Number(previous),'legacy private opt-out cannot suppress required alerts');
    const unreadChat=async()=> (await c.query(inboxSql,[profileId,scope.institutionId,[scope.campusId]])).rows[0].newest_chat;
    // Transaction timestamps tie in this fixture. Check the exact linked alert as well.
    const alertUnread=async()=> (await c.query(`SELECT i.is_unread FROM communication_inbox i JOIN communication_threads t
      ON t.institution_id=i.institution_id AND t.id=i.thread_id WHERE i.institution_id=$1 AND t.campus_id=$2
      AND i.profile_id=$3 AND t.family_message_id=$4`,[scope.institutionId,scope.campusId,profileId,id])).rows[0].is_unread;
    assert.equal(await alertUnread(),true);
    const alertThread=(await c.query('SELECT id FROM communication_threads WHERE institution_id=$1 AND campus_id=$2 AND family_message_id=$3',
      [scope.institutionId,scope.campusId,id])).rows[0].id;
    assert.equal((await chat(guardian,'rooms',{alertThread})).openRoom,room);
    assert.equal((await chat(teacher,'rooms',{alertThread})).openRoom,undefined);
    assert.equal((await chat(guardian,'rooms',{alertThread:randomUUID()})).openRoom,undefined);
    assert.ok((await chat(guardian,'history',{room})).messages.find((m:{id:string})=>m.id===id).alertId);
    await unreadChat();
    assert.deepEqual((await chat(guardian,'file',{room,id})).file,file);
    await chat(guardian,'read',{room,ids:[id]});
    await chat(guardian,'read',{room,ids:[id]});
    assert.equal((await chat(teacher,'history',{room})).messages[0].seen,1);
    assert.equal(await alertUnread(),false);
    await chat(guardian,'preferences',{direct:true,groups:true});
    const clientId=randomUUID();
    const payload={room,text:'Received',replyTo:id,clientId};
    const reply=await chat(guardian,'send',payload);
    assert.equal((await chat(guardian,'send',payload)).id,reply.id);
    assert.equal((await chat(teacher,'history',{room})).messages[0].quote,'Private');
    await assert.rejects(chat(teacher,'send',{room:group,text:'Test',replyTo:id}),/unavailable/);
    await chat(teacher,'delivered',{room,ids:[reply.id]});
    assert.equal((await chat(guardian,'history',{room})).messages[0].delivered,1);
    await assert.rejects(chat(guardian,'configure',{room,pinned:true,muted:true,archived:false}),/unavailable/);
    await chat(guardian,'configure',{room:group,pinned:false,muted:true,archived:false});
    const priorMuted=await count();
    await chat(teacher,'send',{room:group,text:'Group muted'});
    assert.equal(await count(),priorMuted);
    await chat(guardian,'configure',{room,pinned:true,muted:false,archived:false});
    await chat(teacher,'send',{room,text:'Quiet'});
    const recent=(await chat(guardian,'rooms')).rooms[0];
    assert.equal(recent.preview,'Quiet');
    assert.equal(recent.unread,1);
    await chat(guardian,'configure',{room,pinned:false,muted:false,archived:false});
    await chat(teacher,'send',{room,text:'Follow up'});
    assert.ok(Number(await count())>Number(previous));
    const secondAccount=(await c.query("INSERT INTO auth_accounts(mobile,password_hash) VALUES('9995552242','test') RETURNING id")).rows[0].id;
    await c.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9995552242')",[student]);
    const secondProfile=(await c.query(`INSERT INTO auth_profiles(institution_id,campus_id,account_id,display_name,profile_type)
      VALUES($1,$2,$3,'Second parent','PARENT') RETURNING id`,[scope.institutionId,campusId,secondAccount])).rows[0].id;
    await c.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='PARENT'",[secondProfile]);
    const second={...guardian,profileId:secondProfile,accountId:secondAccount};
    assert.equal((await chat(second,'history',{room:group})).messages.length,0);
    await assert.rejects(chat(second,'history',{room}),/unavailable/);
    await chat(teacher,'send',{room:group,text:'Welcome'});
    assert.equal((await chat(second,'history',{room:group})).messages.length,1);
    await c.query('DELETE FROM student_parents WHERE student_id=$1',[student]);
    await assert.rejects(chat(guardian,'file',{room,id}),/unavailable/);
    console.log('Family messages, group policy, permissions, mute, attachment revocation and receipts passed.');
  }
  console.log('Private intervention invitations, booking, agreement and ordinary calendar passed.');
  console.log('Engagement, teacher follow-up, muted alerts, parent isolation and late practice passed.');
  }
  console.log('Year setup, scope, instalments, generation, versioning and independent publication passed.');
}finally{await c.query('ROLLBACK');c.release();await db.end();}

