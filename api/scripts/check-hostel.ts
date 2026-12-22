import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import {execute,rights} from '../src/services/hostel.js';
import * as repo from '../src/repositories/hostel.js';
import {AccessDenied} from '../src/services/timetable.js';

const c=await db.connect();
try{
  await c.query('BEGIN');
  if(!(await c.query("SELECT to_regclass('hostel_stays') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/120_hostel.sql','utf8'));
  const row=(await c.query(`SELECT d.campus_course_section_id AS section,st.institution_id AS "institutionId",st.campus_id AS "campusId",
    y.id AS "yearId",p.id AS "profileId",p.account_id AS "accountId",st.id AS student
    FROM students st JOIN institution_academic_years y ON y.institution_id=st.institution_id
    JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=st.institution_id AND d.campus_id=st.campus_id
      AND d.academic_year_id=y.id AND d.is_current AND d.is_active AND st.is_active AND NOT st.soft_deleted
    JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts a ON a.mobile=sp.mobile_number OR sp.mobile_lookup=contact_index(a.mobile)
    JOIN auth_profiles p ON p.institution_id=st.institution_id AND p.profile_type='PARENT'
      AND p.account_id=a.id AND p.is_active AND (p.campus_id IS NULL OR p.campus_id=st.campus_id)
    WHERE st.campus_id IS NOT NULL AND a.is_active AND NOT a.is_locked
      AND EXISTS(SELECT FROM institutions i WHERE i.id=st.institution_id AND i.code NOT ILIKE '%demo%' AND i.is_active)
      AND NOT EXISTS(SELECT FROM hostel_stays h WHERE h.institution_id=st.institution_id AND h.student_id=st.id AND h.ended IS NULL) LIMIT 1`)).rows[0];
  assert.ok(row,'Local fixture needs a school with a parent, student and academic year');

  const parent={...row,tenantId:row.institutionId,roleCode:'PARENT',permissions:['hostel.view','hostel.request','hostel.manage','hostel.supervise','hostel.attendance.view'],disabledFeatures:new Set()};
  const staff={...parent,accountId:(await c.query('SELECT id FROM auth_accounts WHERE id<>$1 LIMIT 1',[row.accountId])).rows[0].id,
    roleCode:'SUPER_ADMIN',permissions:[...parent.permissions,'hostel.attendance.manage']};
  const warden={...staff,roleCode:'HOSTEL_WARDEN'};
  assert.throws(()=>rights({...staff,disabledFeatures:new Set(['HOSTEL'])}));
  let building:string|undefined;
  const run=(action:Parameters<typeof execute>[3],body:object={},actor=staff):Promise<any>=>
    execute(c,row,actor,action,{building,studentId:row.student,...body});
  if((await c.query('SELECT code FROM institutions WHERE id=$1',[row.institutionId])).rows[0].code===env.DEMO_INSTITUTION_CODE){
    await assert.rejects(run('building',{name:'Denied'}),/read-only/);
    env.DEMO_INSTITUTION_CODE=randomUUID();
  }
  await assert.rejects(run('building',{name:'Denied'},warden),AccessDenied);
  building=(await run('building',{name:randomUUID()})).id;
  await assert.rejects(run('list',{},warden),AccessDenied);
  assert.equal((await repo.buildings(c,{...row,institutionId:randomUUID()})).length,0);
  assert.equal((await repo.buildings(c,{...row,campusId:randomUUID()})).length,0);
  await assert.rejects(run('list',{studentId:randomUUID()},parent),AccessDenied);
  const room=(await run('room',{name:'101',beds:2})).id;
  const p={room,student:row.student,bed:1,plan:'Standard'};
  await run('maintenance',{room,maintenance:true});
  await assert.rejects(run('allocate',p),/unavailable/);
  await run('maintenance',{room,maintenance:false});
  const stay=(await run('allocate',p)).id;
  await assert.rejects(run('allocate',p),/occupied/);
  await assert.rejects(run('maintenance',{room,maintenance:true}),/Vacate/);
  const date=(await run('list')).today;
  await run('mark',{date,stay,slot:'Morning',status:'Present'});
  await run('menu',{date,slot:'Breakfast',menu:'Idli'});
  await run('mark',{date,stay,slot:'Breakfast',status:'Served'});
  await run('log',{kind:'Round',outcome:'Clear'});
  const own=await run('list',{},parent);
  assert.equal(own.logs.length,0);assert.equal(own.rooms.length,0);assert.equal(own.marks.length,2);
  await assert.rejects(run('vacate',{stay},parent),AccessDenied);
  const id=(await run('request',{stay,purpose:'Home visit',departure:new Date(Date.now()-10000).toISOString(),
    due:new Date(Date.now()+600000).toISOString()},parent)).id;
  await assert.rejects(run('change',{id,state:'Approved'},parent));
  await assert.rejects(run('change',{id,state:'Out'}));
  await run('change',{id,state:'Approved'});
  await run('change',{id,state:'Out'});
  await assert.rejects(run('mark',{date,stay,slot:'Evening',status:'Present'}));
  await run('mark',{date,stay,slot:'Evening',status:'Out'});
  await assert.rejects(run('vacate',{stay}),/outing/);
  await run('change',{id,state:'Returned'});
  const destination=(await run('building',{name:randomUUID()})).id;
  const nextRoom=(await run('room',{building:destination,name:'102',beds:2})).id;
  await assert.rejects(run('allocate',{...p,stay,destination,room:nextRoom,bed:3}),/unavailable/);
  assert.equal((await run('list')).residents[0].id,stay);
  const moved=(await run('allocate',{...p,stay,destination,room:nextRoom,bed:2})).id;
  building=destination;
  assert.equal((await run('list')).marks.length,3);
  await run('vacate',{stay:moved});
  assert.equal((await run('list')).residents.length,0);
  console.log('Hostel checks passed; rolling back.');
}finally{
  await c.query('ROLLBACK');c.release();await db.end();
}
