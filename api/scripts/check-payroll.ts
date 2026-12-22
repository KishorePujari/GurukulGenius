import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import * as repo from '../src/repositories/payroll.js';
import {calculate} from '../src/services/payroll-rules.js';
import {postPayroll} from '../src/repositories/accounting.js';
if(!['localhost','127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname)) throw Error('Local test only');
const c=await db.connect();
try{
  await c.query('BEGIN');
  if(!(await c.query("SELECT to_regclass('book_years') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/111_accounting.sql','utf8'));
  await c.query("SET LOCAL lock_timeout='2s'");
  if(!(await c.query("SELECT to_regclass('employee_register') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/103_staff_operations.sql','utf8'));
  const s=(await c.query(`SELECT st.institution_id AS "institutionId",st.primary_campus_id AS "campusId",
    p.id AS "profileId",p.account_id AS "accountId",date_trunc('month',current_date)::date::text AS date
    FROM staff st JOIN staff_employment e ON e.staff_id=st.id JOIN auth_profiles p ON p.institution_id=st.institution_id
    WHERE st.is_active AND NOT st.soft_deleted AND st.primary_campus_id IS NOT NULL AND e.exit_date IS NULL
      AND (e.joining_date IS NULL OR e.joining_date<=date_trunc('month',current_date)) LIMIT 1`)).rows[0];
  assert.ok(s,'Need active staff');
  const key='temporary integration key';
  const record=(await repo.register(c,s)).find(x=>x.status!=='Leave');
  assert.ok(record);
  await repo.audit(c,s,s,'test');
  await repo.saveMarks(c,s,s,[{id:record.id,status:'Half day'}]);
  assert.equal((await repo.register(c,s)).find(x=>x.id===record.id)?.version,record.version+1);
  await repo.salary(c,s,s,record.id,{basic:3000000,allowances:0,pf:100,tax:0,other:0},key);
  const row=(await repo.month(c,s,key)).find(x=>x.id===record.id);
  assert.ok(row&&row.half&&row.terms?.basic===3000000);
  const id=await repo.processRun(c,s,s,[calculate(row)],key);
  assert.ok(await repo.locked(c,s));
  assert.equal((await repo.run(c,s,key)).rows[0].id,record.id);
  assert.equal((await repo.slip(c,s,s,key)).length,0);
  await repo.decide(c,s,s,id,true);
  await postPayroll(c,s.institutionId,s.campusId,id,key);
  await assert.rejects(postPayroll(c,s.institutionId,s.campusId,id,key));
  assert.equal(Number((await c.query('SELECT net+deductions earned FROM book_payroll WHERE institution_id=$1 AND run_id=$2',
    [s.institutionId,id])).rows[0].earned),calculate(row).earned);
  await assert.rejects(repo.decide(c,s,s,id,false));
  assert.equal((await repo.run(c,s,key)).status,'APPROVED');
  assert.equal((await repo.run(c,{...s,institutionId:s.campusId},key)),undefined);
  console.log('Staff payroll SQL checks passed');
} finally {
  await c.query('ROLLBACK');
  c.release();
  await db.end();
}
