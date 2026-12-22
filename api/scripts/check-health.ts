import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {rights,transition,present} from '../src/services/school-health.js';
import * as repo from '../src/repositories/school-health.js';

const c=await db.connect();
try{
  await c.query('BEGIN');
  if(!(await c.query("SELECT to_regclass('school_health_events') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/118_school_health.sql','utf8'));
  const row=(await c.query(`SELECT d.campus_course_section_id AS section,st.institution_id AS "institutionId",st.campus_id AS "campusId",
    y.id AS "yearId",p.id AS "profileId",p.account_id AS "accountId",st.id AS student
    FROM students st JOIN institution_academic_years y ON y.institution_id=st.institution_id
    JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=st.institution_id AND d.campus_id=st.campus_id
      AND d.academic_year_id=y.id AND d.is_current AND d.is_active AND st.is_active AND NOT st.soft_deleted
    JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts a ON a.mobile=sp.mobile_number OR sp.mobile_lookup=contact_index(a.mobile)
    JOIN auth_profiles p ON p.institution_id=st.institution_id AND p.profile_type='PARENT'
      AND p.account_id=a.id AND p.is_active AND (p.campus_id IS NULL OR p.campus_id=st.campus_id)
    WHERE st.campus_id IS NOT NULL LIMIT 1`)).rows[0];
  assert.ok(row,'Local fixture needs a school with a parent, student and academic year');

  const s={...row,studentId:row.student};
  const actor={...row,roleCode:'PARENT',permissions:['health.view','health.consent','health.manage'],disabledFeatures:new Set()};
  const family=rights(actor),staff=rights({...actor,roleCode:'HEALTH_OFFICER'});
  assert.throws(()=>rights({...actor,roleCode:'TEACHER'}));
  assert.throws(()=>rights({...actor,disabledFeatures:new Set(['HEALTH_RECORDS'])}));
  process.env.HEALTH_RECORD_SECRET=randomUUID();
  await c.query('UPDATE student_health SET intake_cipher=NULL WHERE student_id IN (SELECT id FROM students WHERE institution_id=$1 AND id=$2)',[s.institutionId,s.studentId]);
  await repo.intake(c,s.institutionId,s.studentId,s,{allergies:'Sample'});
  assert.equal((await repo.student(c,s,true)).intake.allergies,'Sample');
  await repo.append(c,s,s,'profile',{contacts:[{phone:'123456789'}]});
  await repo.append(c,s,s,'visit',{summary:'Shared',privateNote:'Internal'});
  await repo.append(c,s,s,'order',{scheduled:new Date().toISOString()});
  const history=await repo.events(c,s);
  assert.equal((await repo.events(c,{...s,institutionId:randomUUID()})).length,0);
  assert.equal(await repo.student(c,{...s,campusId:randomUUID()},false),undefined);
  assert.ok(!JSON.stringify(present(history,true,true)).match(/Internal|123456789/));
  const ref=history[0].id,p={ref,result:'Given',details:'Recorded',checked:true};
  assert.throws(()=>transition(history,'dose',p,staff));
  await repo.append(c,s,s,'consent',{},ref);
  const authorized=await repo.events(c,s);
  assert.throws(()=>transition(authorized,'dose',p,family));
  assert.throws(()=>transition([{...history[0],kind:'revoke',ref},...authorized],'dose',p,staff));
  await repo.append(c,s,s,'dose',transition(authorized,'dose',p,staff).data,ref);
  const awaited=await repo.events(c,s);
  assert.throws(()=>transition(awaited,'dose',p,staff));
  assert.ok(await repo.notify(c,s));
  console.log('Health checks passed; rolling back.');
}finally{
  await c.query('ROLLBACK');c.release();await db.end();
}
