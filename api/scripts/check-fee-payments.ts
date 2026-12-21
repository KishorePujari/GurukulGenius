import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import {apply,reserve,active} from '../src/repositories/fee-payments.js';
import {create,issue,invoices,receipts} from '../src/repositories/fees.js';
import {batch,charge,remind} from '../src/repositories/fee-automation.js';
import {report} from '../src/services/fee-reports.js';
import {summary} from '../src/repositories/fee-reports.js';
import {schedule,splitPlan} from '../src/services/fee-schedule.js';
import ExcelJS from 'exceljs';

if (!['localhost','127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname)) throw Error('Local test only');
const c=await db.connect();
try {
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='2s'");
  if (!(await c.query("SELECT to_regclass('fee_payment_intents') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/101_fee_payments.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_late_charges') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/102_advanced_fees.sql','utf8'));
  const row=(await c.query(`SELECT st.institution_id AS "institutionId",st.campus_id AS "campusId",
    y.id AS "yearId",p.id AS "profileId",p.account_id AS "accountId",st.id AS student
    FROM students st JOIN institution_academic_years y ON y.institution_id=st.institution_id
    JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts a ON a.mobile=sp.mobile_number OR sp.mobile_lookup=contact_index(a.mobile)
    JOIN auth_profiles p ON p.institution_id=st.institution_id AND p.profile_type='PARENT'
      AND p.account_id=a.id AND p.is_active AND (p.campus_id IS NULL OR p.campus_id=st.campus_id)
    WHERE st.campus_id IS NOT NULL LIMIT 1`)).rows[0];
  assert.ok(row,'Local fixture needs a school with a parent, student and academic year');
  const plan=await create(c,row,row.profileId,'temporary-'+Date.now(),'2026-04-01',[{name:'Tuition',amount:12000}]);
  const invoice=await issue(c,row,row.profileId,plan,row.student);
  const trial=await reserve(c,row,invoice,12000,'test',row);
  assert.equal(await apply(c,trial,'plink_Trial','Test paid'),'Test paid');
  assert.equal((await receipts(c,row,invoice)).length,0);
  const payment=await reserve(c,row,invoice,12000,'live',row);
  assert.equal((await active(c,row,invoice))?.id,payment.id);
  for (let i=0;i<2;i++) assert.equal(await apply(c,payment,'plink_Simulated','Paid'),'Paid');
  assert.equal((await receipts(c,row,invoice)).length,1);
  assert.equal(Number((await invoices(c,row,row.student,'',1,invoice))[0].balance),0);
  const stale=await reserve(c,row,invoice,12000,'live',row);
  assert.equal(await apply(c,stale,'plink_Stale','Paid'),'Review');
  assert.equal((await receipts(c,row,invoice)).length,1);
  console.log('Test isolation, one receipt, zero balance and mismatch review passed');
  const rules=schedule.parse({cycle:'Monthly',count:3,remind:3,late:{kind:'Daily',grace:1,rate:100,cap:500}});
  const lines=[{name:'Lab',amount:10000}];
  const name='schedule-'+Date.now();
  const parent=await create(c,row,row.profileId,name,'2020-01-31',lines,rules);
  const parts=splitPlan(lines,'2020-01-31',rules,{start:'2020-01-01',end:'2020-12-31'});
  for (const part of parts) await create(c,row,row.profileId,name+part.due,part.due,part.components,rules,parent);
  const before=await summary(c,row,row.student);
  const first=await issue(c,row,row.profileId,parent,row.student);
  assert.ok((await batch(c,row)).some((r:{id:string})=>r.id===first));
  for (let n=0;n<2;n++) await charge(c,row,first,100);
  assert.equal(Number((await summary(c,row,row.student)).outstanding)-Number(before.outstanding),10100);
  assert.ok(await remind(c,row,first,'due soon'));
  assert.equal(await remind(c,row,first,'due soon'),0);
  for (const kind of ['Collections','Concessions','Reconciliation','Outstanding']) {
    const preview=await report(c,row,{kind},false);
    if (kind!=='Concessions') assert.ok(preview.count);
  }
  const xlsx=await report(c,row,{kind:'Outstanding'},true);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(xlsx.file!,'base64'));
  assert.ok(book.getWorksheet('Outstanding')!.rowCount>=4);
  console.log('Schedule, daily charge, reminder deduplication, reports and Excel passed');
} finally {
  await c.query('ROLLBACK');
  c.release();
  await db.end();
}
