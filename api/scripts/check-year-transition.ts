import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {env} from '../src/config.js';
import {db} from '../src/db.js';
import {provision} from '../src/repositories/onboarding.js';
import {schoolSchema,starters} from '../src/services/onboarding.js';
import {execute,rights} from '../src/services/enrollment.js';
import {feeAction} from '../src/services/manual-fees.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

assert.equal(env.NODE_ENV,'development');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(env.DATABASE_URL).hostname));
const c=await db.connect();
try{
  await c.query('BEGIN');
  const sql=await readFile('sql/migrations/161_year_transition.sql','utf8');
  await c.query(sql);await c.query(sql);
  const actor=(await c.query('SELECT account_id AS "accountId",id AS "profileId" FROM auth_profiles LIMIT 1')).rows[0];
  const requestId=randomUUID();
  const school=schoolSchema.parse({requestId,name:requestId,shortName:'Test',address:'Test',city:'Test',
    state:'Test',pin:'500001',adminName:'Admin',mobile:'9995552221',template:'PRIMARY',classes:Array.from({length:5},(_,i)=>({name:'Class '+(i+1),sections:[{code:'A'}]})),startDate:'2026-04-01',endDate:'2027-03-31'});
  const {job}=await provision(c,actor,school,starters[1],requestId.slice(0,8),null,randomUUID());
  const campusId=(await c.query('SELECT campus_id FROM onboarding_jobs WHERE id=$1',[requestId])).rows[0].campus_id;
  const scope={institutionId:job.institutionId,campusId,mode:'lifecycle' as const};
  const a:TenantAccessProfile={...actor,tenantId:scope.institutionId,campusId,roleCode:'PRINCIPAL',disabledFeatures:new Set(),
    permissions:['students.promote','fees.plan.manage','fees.collect','fees.credit.manage']};
  const run=(action:Parameters<typeof execute>[3],body:object):Promise<any>=>execute(c,a,scope,action,body);
  for(const op of ['previewYear','roster','commitYear','yearHistory'] as const){
    assert.throws(()=>rights({...a,permissions:['certificates.manage']},'lifecycle',op));
    assert.throws(()=>rights({...a,roleCode:'PARENT'},'lifecycle',op));
    assert.throws(()=>rights({...a,disabledFeatures:new Set(['STUDENT_MANAGEMENT'])},'lifecycle',op));
    assert.throws(()=>rights(a,'admissions',op));
  }
  const original=(await run('list',{})).sections;
  const from=original[0],other=original.find((t:any)=>t.courseId!==from.courseId);
  const year=(await c.query(`INSERT INTO institution_academic_years(institution_id,year_code,display_name,start_date,end_date)
    VALUES($1,'2027','Next','2027-04-01','2028-03-31') RETURNING id`,[scope.institutionId])).rows[0].id;
  async function add(course:string){
    return (await c.query(`WITH o AS (INSERT INTO campus_course_offerings(institution_id,campus_id,course_id,academic_year_id)
      VALUES($1,$2,$3,$4) RETURNING id)
      INSERT INTO campus_course_sections(campus_id,course_id,section_name,campus_course_offering_id)
      SELECT $2,$3,'A',id FROM o RETURNING id`,[scope.institutionId,campusId,course,year])).rows[0].id;
  }
  const promoted=await add(other.courseId),retained=await add(from.courseId);
  await c.query(`WITH st AS (INSERT INTO students(institution_id,campus_id,student_unique_id,first_name,full_name,admission_number)
    SELECT $1,$2,gen_random_uuid()::text,'Test','Test '||i,'TEST'||i FROM generate_series(1,3) i RETURNING id,admission_number)
    INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,
    campus_course_offering_id,campus_course_section_id,roll_number)
    SELECT id,$1,$2,$3,$4,$5,$6,admission_number FROM st`,[scope.institutionId,campusId,from.year,from.courseId,from.offering,from.id]);
  const source=from.id;
  const {students}=await run('roster',{source});
  const [one,two,three]=students.map(({id,revision}:{id:string;revision:string})=>({id,revision}));
  const term={...scope,yearId:from.year};
  const fee=(action:Parameters<typeof feeAction>[3],body:object):Promise<any>=>feeAction(c,a,term,action,body);
  const plan=(await fee('plan',{name:'Tuition',due:'2026-06-01',components:[{name:'Tuition',amount:15000}]})).id;
  const invoice=(await fee('issue',{student:one.id,plan})).id;
  await fee('advance',{student:one.id,amount:500,method:'Cash',reference:'TEST-ADV',note:'Test advance'});
  const decisions=[{...one,kind:'Promoted',section:promoted,roll:'01'},
    {...two,kind:'Detained',section:retained,roll:'02'},{...three,kind:'Alumni',cleared:true}];
  const preview=(rows=decisions)=>run('previewYear',{source,year:rows.every(r=>r.kind==='Alumni')?null:year,reason:'Annual review',decisions:rows});
  await assert.rejects(run('previewYear',{source,year,reason:'Annual review',decisions:[decisions[2]]}),/destination year/);
  await assert.rejects(preview([{...one,kind:'Alumni',cleared:true}]),/clearance/);
  await assert.rejects(preview([decisions[0],{...decisions[0],...two}]),/allocated/);
  await assert.rejects(preview([{...decisions[0],revision:'old'}]),/changed/);
  await assert.rejects(preview([{...decisions[0],section:randomUUID()}]),/destination/);
  await assert.rejects(preview([{...decisions[0],section:retained}]),/detention/);
  const {batch}=await preview();
  const confirm={batch,confirmed:true};
  await assert.rejects(execute(c,{...a,profileId:randomUUID()},scope,'commitYear',confirm),/unavailable/);
  await assert.rejects(execute(c,a,{...scope,campusId:randomUUID()},'commitYear',confirm));
  await c.query('INSERT INTO admission_limits VALUES ($1,$2,$3,1)',[scope.institutionId,campusId,promoted]);
  await assert.rejects(preview([decisions[0],{...decisions[0],...two,roll:'03'}]),/capacity/);
  assert.equal((await run('commitYear',confirm)).completed,3);
  assert.equal((await run('commitYear',confirm)).completed,3);
  assert.equal((await run('yearHistory',{})).batches.length,1);
  assert.equal((await run('history',three)).history[0].kind,'Alumni');
  assert.equal((await run('history',one)).history[0].details.next.roll,'01');
  const details=await c.query('SELECT * FROM student_academic_details WHERE institution_id=$1 AND campus_id=$2',[scope.institutionId,campusId]);
  assert.equal(details.rowCount,5);
  assert.equal(details.rows.filter((x:{is_current:boolean})=>x.is_current).length,2);
  const dues=async()=> (await feeAction(c,a,{...term,yearId:year},'list',{}) as any).priorDues;
  assert.equal((await dues())[0].amount,'15000');
  assert.equal((await feeAction(c,a,{...term,yearId:year},'credit',{student:one.id}) as any).balance,500);
  await fee('collect',{invoice,amount:15000,balance:15000,reference:'TEST-PAY',method:'Cash'});
  assert.deepEqual(await dues(),[]);
  console.log('Mixed transition, scope, conflicts, history, retry, live dues and campus credits passed.');
}finally{
  await c.query('ROLLBACK');c.release();await db.end();
}
