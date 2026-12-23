import {setup} from '../src/services/year-setup.js';
import {generate} from '../src/services/timetable-generator.js';
import {emptySchedule} from '../src/services/schedule-rules.js';
import {readPlan,savePlan} from '../src/services/timetable.js';
import {availability,load,references} from '../src/repositories/timetable.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {env} from '../src/config.js';
import {db} from '../src/db.js';
import {provision} from '../src/repositories/onboarding.js';
import {schoolSchema,starters} from '../src/services/onboarding.js';
import {execute} from '../src/services/enrollment.js';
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
  const actor=(await c.query('SELECT account_id AS "accountId",id AS "profileId" FROM auth_profiles LIMIT 1')).rows[0];
  const requestId=randomUUID();
  const school=schoolSchema.parse({requestId,name:requestId,shortName:'Test',address:'Test',city:'Test',
    state:'Test',pin:'500001',adminName:'Admin',mobile:'9995552221',template:'PRIMARY',startDate:'2026-04-01',endDate:'2027-03-31'});
  const {job}=await provision(c,actor,school,starters[1],requestId.slice(0,8),null,randomUUID());
  const campusId=(await c.query('SELECT campus_id FROM onboarding_jobs WHERE id=$1',[requestId])).rows[0].campus_id;
  const scope={institutionId:job.institutionId,campusId,mode:'lifecycle' as const};
  const a:TenantAccessProfile={...actor,tenantId:scope.institutionId,campusId,roleCode:'PRINCIPAL',disabledFeatures:new Set(),
    allowedCampusIds:[campusId],permissions:['academics.manage','students.promote','fees.plan.manage','fees.collect','fees.credit.manage']};
  const run=(action:Parameters<typeof execute>[3],body:object):Promise<any>=>execute(c,a,scope,action,body);
  const original=(await run('list',{})).sections;
  const from=original[0];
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
  console.log('Year setup, scope, instalments, generation, versioning and independent publication passed.');
}finally{await c.query('ROLLBACK');c.release();await db.end();}

