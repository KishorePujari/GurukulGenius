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
import * as routes from '../src/repositories/payment-routes.js';
import * as vault from '../src/repositories/fee-credentials.js';
import * as events from '../src/repositories/special-collections.js';
import {feeAction} from '../src/services/manual-fees.js';
import {bulk,family} from '../src/repositories/fee-batches.js';
import {familyAction} from '../src/services/fee-batches.js';
import * as ledger from '../src/repositories/fee-adjustments.js';
import {collect} from '../src/repositories/fees.js';
import * as finance from '../src/repositories/finance.js';
import {dashboard} from '../src/services/finance.js';
import * as books from '../src/repositories/books.js';
import * as store from '../src/repositories/procurement.js';
import * as distribution from '../src/repositories/distribution.js';
import * as operations from '../src/repositories/store-operations.js';
import * as assets from '../src/repositories/assets.js';
import * as facilities from '../src/repositories/facilities.js';
import * as visitor from '../src/repositories/visitor.js';
import {rights as visitorRights} from '../src/services/visitor.js';
import * as accounting from '../src/repositories/accounting.js';
import {annual,statements} from '../src/services/accounting.js';

if (!['localhost','127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname)) throw Error('Local test only');
const c=await db.connect();
try {
  await c.query('BEGIN');
  await c.query("SET LOCAL lock_timeout='2s'");
  if (!(await c.query("SELECT to_regclass('fee_payment_intents') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/101_fee_payments.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_late_charges') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/102_advanced_fees.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_payment_routes') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/104_payment_routes.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_merchant_credentials') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/105_payment_credentials.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_registrations') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/106_special_collections.sql','utf8'));
  if (!(await c.query("SELECT 1 FROM information_schema.columns WHERE table_name='fee_payment_intents' AND column_name='family_id'")).rowCount)
    await c.query(await readFile('sql/migrations/107_family_payments.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_credits') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/108_fee_adjustments.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('fee_settlements') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/109_financial_reconciliation.sql','utf8'));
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
  if (!(await c.query("SELECT to_regclass('expense_bills') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/110_expense_books.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('book_years') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/111_accounting.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('store_orders') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/112_procurement.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('store_kits') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/113_school_store.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('store_transfers') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/114_store_operations.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('asset_register') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/115_fixed_assets.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('facility_orders') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/116_facilities.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('visitor_passes') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/117_visitor_security.sql','utf8'));
  if (!(await c.query("SELECT to_regclass('store_transfers') AS t")).rows[0].t)
    await c.query(await readFile('sql/migrations/114_store_operations.sql','utf8'));
  {
    await c.query('SAVEPOINT procurement');
    const p=row.profileId,sku='TEST-PEN',po='TEST-PO',ref='TEST-GRN';
    await store.lock(c,row,true);
    await store.product(c,row,p,{sku,name:'Test pens',unit:'box',minimum:2});
    await store.order(c,row,p,row.accountId,{po,vendor:'Store fixture',category:'Supplies',purpose:'Class',
      lines:[{sku,quantity:10,price:150}]});
    const review={po,decision:'Approved',reason:'Checked'};
    await assert.rejects(store.review(c,row,p,row.accountId,review));
    await store.review(c,row,p,crypto.randomUUID(),review);
    const receipt={ref,po,purpose:'Delivery',lines:[{sku,quantity:4}]};
    await store.move(c,row,p,receipt);
    assert.equal((await store.match(c,row,ref)).total,'600');
    assert.equal(await store.match(c,{...row,campusId:row.accountId},ref),undefined);
    assert.equal(await store.match(c,{...row,institutionId:row.accountId},ref),undefined);
    const billId=await books.create(c,row,p,row.accountId,{day:'2041-02-04',category:'Supplies',vendor:'Store fixture',
      bill:'INV01',purpose:'Fixture',amount:600});
    await store.link(c,row,ref,billId);
    assert.equal((await store.match(c,row,ref)).state,'Pending');
    assert.equal((await store.list(c,row,'history',0,ref,row.accountId))[0].bill,'INV01');
    assert.equal((await store.list(c,row,'orders',0,po,row.accountId))[0].lines[0].received,4);
    await store.move(c,row,p,{ref:'ISSUE-01',purpose:'Class',lines:[{sku,quantity:3}]});
    await assert.rejects(store.move(c,row,p,{ref:'ISSUE-02',purpose:'Class',lines:[{sku,quantity:2}]}));
    await assert.rejects(store.move(c,row,p,{...receipt,ref:'EXCESS',lines:[{sku,quantity:7}]}));
    assert.equal((await store.list(c,row,'stock',0,sku,row.accountId))[0].stock,'1');
    await c.query('SAVEPOINT assets');
    const asset={tag:'FA-TEST-115',name:'Fixture',category:'Equipment',location:'Office',sku,started:'2025-01-31',
      cost:120000,salvage:0,life:12,warranty:'2026-02-01'};
    const source=await operations.record(c,row,p,'Fixed asset',asset.tag,[{sku,delta:-1}]);
    await assets.register(c,row,p,asset,source);
    assert.equal((await store.list(c,row,'stock',0,sku,row.accountId))[0].stock,'0');
    await assets.event(c,row,p,asset.tag,1,'Registered',{});
    await assets.update(c,row,asset.tag,1,{location:'Hall',holder:null});
    await assert.rejects(assets.update(c,row,asset.tag,1,{location:'Library',holder:null}));
    await assets.update(c,row,asset.tag,2,{due:'2026-02-01',frequency:6});
    assert.equal((await assets.read(c,row,'2026-01-15','due',asset.tag,0)).rows[0].version,3);
    assert.equal((await assets.history(c,{...row,campusId:p},asset.tag,0)).length,0);
    const roundId=await assets.start(c,row,p,'Fixture round',true);
    await assert.rejects(assets.finish(c,row,p,roundId));
    await assert.rejects(assets.round(c,row,roundId,false));
    const obs={id:roundId,kind:'Asset' as const,code:asset.tag,actual:1,condition:'Found' as const,note:''};
    await assets.observe(c,row,p,obs);
    await assert.rejects(assets.observe(c,row,p,obs));
    await assets.observe(c,row,p,{...obs,kind:'Stock',code:sku,actual:2,condition:'Counted'});
    assert.equal((await assets.report(c,row,roundId,sku,0,true)).rows[0].actual,'2');
    await c.query(`UPDATE asset_checks SET checked_at=now(),checked_by=$4,actual=expected
      WHERE institution_id=$1 AND campus_id=$2 AND round_id=$3 AND checked_at IS NULL`,
      [row.institutionId,row.campusId,roundId,p]);
    await assets.finish(c,row,p,roundId);
    assert.ok((await assets.round(c,row,roundId,true)).closed);
    await assert.rejects(assets.observe(c,row,p,obs));
    await assert.rejects(assets.finish(c,row,p,roundId));
    await assert.rejects(assets.round(c,{...row,institutionId:p},roundId,true));
    await assert.rejects(assets.employee(c,row,'NO-EMPLOYEE-115'),/active staff ID/);
    await c.query('ROLLBACK TO assets');
    console.log('Asset conversion, versioning, schedule, count and campus scope passed');
    const plan=await create(c,row,p,'Fixture store kit','2041-02-04',[{name:'School Store',amount:500}]);
    const kit=await distribution.create(c,row,p,{section:row.section,name:'Fixture kit',
      items:[{category:'Books',label:'Reading',quantity:2,skus:[sku]}]},plan);
    const roster=()=>distribution.roster(c,row,row.section,kit,row.student);
    assert.equal((await roster()).length,1);
    await distribution.allocate(c,row,p,kit,[row.student],plan);
    assert.equal((await roster()).length,0);
    assert.equal((await distribution.kits(c,row,kit))[0].assigned,'1');
    assert.equal((await distribution.allocations(c,row,{student:row.accountId})).length,0);
    const [assigned]=await distribution.allocations(c,row,{student:row.student,kit});
    assert.ok(assigned.charged);
    const charges=await invoices(c,row,row.student,'Fixture store kit',1);
    assert.equal(charges.length,1);
    assert.equal((await bulk(c,row,plan,[])).invoices,0);
    await assert.rejects(issue(c,row,p,plan,row.student));
    await store.move(c,row,p,{ref:'KIT-TEST',purpose:'Handover',lines:[{sku,quantity:1}]});
    await distribution.log(c,row,p,assigned.id,'KIT-TEST');
    assert.equal((await distribution.allocations(c,row,{id:assigned.id}))[0].history[0].quantity,1);
    assert.equal((await distribution.available(c,row,[sku]))[0].stock,'0');
    await distribution.notify(c,row,[row.student],'Fixture');
    console.log('School Store: allocation, invoice, handover, parent queue and stock passed');
    await c.query('SAVEPOINT failed_exchange');
    await assert.rejects(operations.record(c,row,p,'Exchange','Fixture',[{sku,delta:1},{sku:'NO-STOCK-114',delta:-1}]));
    await c.query('ROLLBACK TO failed_exchange');
    assert.equal((await distribution.available(c,row,[sku]))[0].stock,'0');
    const returned=await operations.record(c,row,p,'Return','Fixture',[{sku,delta:0,damaged:1}]);
    await distribution.log(c,row,p,assigned.id,returned);
    const history=(await distribution.allocations(c,row,{id:assigned.id}))[0].history;
    assert.equal(history.reduce((n:number,x:{quantity:number})=>n+x.quantity,0),0);
    await operations.record(c,row,p,'Restore','Fixture',[{sku,delta:1,damaged:-1}]);
    const other={...row,campusId:(await c.query("INSERT INTO campuses(institution_id,code,name) VALUES($1,'T114','Test destination') RETURNING id",[row.institutionId])).rows[0].id};
    await store.product(c,other,p,{sku,name:'Test pens',unit:'box',minimum:2});
    await operations.dispatch(c,row,p,{destination:other.campusId,sku,quantity:1,reason:'Fixture',ref:'MOVE1'});
    await assert.rejects(operations.resolve(c,row,p,'MOVE1',true));
    assert.equal((await operations.transfers(c,other,0,''))[0].incoming,true);
    await operations.resolve(c,other,p,'MOVE1',true);
    await assert.rejects(operations.resolve(c,other,p,'MOVE1',true));
    await operations.record(c,other,p,'Quarantine','Test',[{sku,delta:-1,damaged:1}]);
    await operations.record(c,other,p,'Write off','Test',[{sku,delta:0,damaged:-1}]);
    assert.equal((await store.list(c,other,'stock',0,sku,row.accountId))[0].damaged,'0');
    const vendor=(await c.query(`INSERT INTO auth_profiles(account_id,institution_id,campus_id,display_name,profile_type)
      VALUES($1,$2,$3,'Test supplier','STAFF') RETURNING id`,[row.accountId,row.institutionId,row.campusId])).rows[0].id;
    await c.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='VENDOR'",[vendor]);
    await assert.rejects(operations.grant(c,other,p,kit,vendor));
    await operations.grant(c,row,p,kit,vendor);
    assert.deepEqual(await operations.assigned(c,row,vendor),[kit]);
    assert.equal((await distribution.allocations(c,row,{allowed:[kit]})).length,1);
    await operations.grant(c,row,p,kit,null);
    assert.equal((await distribution.allocations(c,row,{allowed:await operations.assigned(c,row,vendor)})).length,0);
    console.log('Returns, quarantine, write-off, transfer replay and vendor revocation passed');
    const tech=(await c.query(`INSERT INTO auth_profiles(account_id,institution_id,campus_id,display_name,profile_type)
      VALUES($1,$2,$3,'Maintenance fixture','STAFF') RETURNING id`,[row.accountId,row.institutionId,row.campusId])).rows[0].id;
    await c.query("INSERT INTO auth_profile_roles(profile_id,role_id,is_primary) SELECT $1,id,true FROM roles WHERE role_code='TECHNICIAN'",[tech]);
    const day=new Date(Date.now()+19800000).toISOString().slice(0,10);
    const amc=await facilities.contract(c,row,tech,{reference:'AMC116',vendor:'Fixture',coverage:'Cooling',amount:1234,starts:day,expires:day});
    const service={title:'Cooling check',location:'Hall',technician:tech,contract:amc,due:day,frequency:3};
    await assert.rejects(facilities.validate(c,other,service));
    await assert.rejects(facilities.validate(c,row,{...service,due:'2200-01-01'}));
    const planId=await facilities.plan(c,row,tech,service);
    await assets.register(c,row,p,{...asset,sku:undefined});
    const assetPlan=await facilities.plan(c,row,tech,{...service,contract:undefined,tag:asset.tag,due:'2190-01-01'});
    await facilities.syncAsset(c,row,asset.tag,'2190-01-01',3);
    await assert.rejects(assets.update(c,row,asset.tag,2,{due:day,frequency:1}));
    assert.equal(await facilities.stop(c,row,assetPlan),asset.tag);
    await facilities.pending('NOT-A-REAL-DEMO',c);
    await facilities.stamp(c,row);
    await facilities.rescan(c,row);
    const [generated]=await facilities.generate(c,row,day);
    assert.ok(generated);
    assert.equal((await facilities.generate(c,row,day)).length,0);
    await facilities.event(c,row,generated.id,1,tech,'Scheduled','Fixture');
    assert.equal((await facilities.history(c,row,p,false,generated.id)).length,0);
    assert.equal((await facilities.history(c,row,tech,false,generated.id)).length,1);
    assert.ok(await facilities.remind(c,row,day));
    assert.equal(await facilities.remind(c,row,day),0);
    await facilities.change(c,row,generated.id,1,'In progress');
    await assert.rejects(facilities.change(c,row,generated.id,1,'Completed'));
    await facilities.change(c,row,generated.id,2,'Completed');
    await facilities.change(c,row,generated.id,3,'Closed');
    const serviceBill=await books.create(c,row,tech,row.accountId,{day,category:'Maintenance',vendor:'Test vendor',
      bill:'FIX116',purpose:'Service',amount:1250});
    await facilities.change(c,row,generated.id,4,'Closed',undefined,serviceBill);
    assert.equal((await facilities.order(c,row,tech,true,generated.id)).bill_state,'Pending');
    await assert.rejects(accounting.schedule(c,row,serviceBill,tech,row.accountId));
    const request=await facilities.report(c,row,p,{title:'Repair',location:'Hall',details:'Fixture',priority:'Normal'});
    await facilities.change(c,row,request,1,'Assigned',{...service,manager:tech});
    assert.equal((await facilities.order(c,row,tech,false,request)).state,'Assigned');
    await assert.rejects(facilities.order(c,other,tech,true,request));
    for(const tab of ['orders','contracts','plans'])assert.ok((await facilities.list(c,row,tech,true,{tab,page:0,q:'',state:''})).length);
    await facilities.advance(c,row,planId,'2041-01-01');
    await facilities.stop(c,row,planId);
    console.log('Facilities: scope, scheduling, AMC coverage, assignments and reminder replay passed');
    const gate=await visitor.addGate(c,row,p,'Test Gate 117','00:00');
    const gateActor={...row,permissions:['visitor.view','visitor.gate'],roleCode:'SECURITY',disabledFeatures:new Set()};
    const gateRights=visitorRights(gateActor);
    const key=await visitor.request(c,row,gateActor,{gate,person:'Test',kind:'Pickup',host:'Parent',purpose:'Collection',
      studentId:row.student,starts:new Date(Date.now()-60000).toISOString(),expires:new Date(Date.now()+60000).toISOString()});
    const code=await visitor.code(c,row,key,p);
    assert.ok(code);
    assert.equal((await visitor.passes(c,other,gateActor,gateRights,undefined,{code})).length,0);
    assert.equal((await visitor.passes(c,row,gateActor,gateRights,undefined,{code},true))[0].linked,true);
    await visitor.change(c,row,key,1,row.accountId,'Approved');
    await visitor.change(c,row,key,2,row.accountId,'Released');
    await assert.rejects(visitor.change(c,row,key,3,row.accountId,'Collected',crypto.randomUUID()));
    await visitor.change(c,row,key,3,row.accountId,'Collected',code);
    await assert.rejects(visitor.change(c,row,key,3,row.accountId,'Collected',code));
    await visitor.event(c,row,key,4,p,'Collected');
    const cancelled=await visitor.request(c,row,gateActor,{gate,person:'Test',kind:'Meeting',host:'Office',purpose:'Meeting',
      starts:new Date(Date.now()-60000).toISOString(),expires:new Date(Date.now()+60000).toISOString()});
    const oldCode=await visitor.code(c,row,cancelled,p);
    await visitor.change(c,row,cancelled,1,row.accountId,'Approved');
    await visitor.change(c,row,cancelled,2,row.accountId,'Cancelled');
    await assert.rejects(visitor.change(c,row,cancelled,2,row.accountId,'Inside',oldCode));
    assert.equal((await visitor.history(c,row,key)).length,1);
    const incident=await visitor.incident(c,row,p,{kind:'Medical',location:'Test gate'});
    await visitor.notify(c,row,'Pending',row.student);
    await visitor.notify(c,row,'Emergency');
    assert.ok((await visitor.dashboard(c,row)).incidents.length);
    await visitor.resolve(c,row,p,incident);
    console.log('Visitor QR scope, parent link, replay, incident and queue SQL passed');
    await c.query('ROLLBACK TO procurement');
    console.log('Procurement scope, review, partial receipt, invoice link and stock limits passed');
  }
  {
    const s={...row,month:'2041-02'},day='2041-02-04',category='Rent';
    const id=await books.create(c,s,row.profileId,row.accountId,{day,vendor:'Fixture',category,bill:'A01',purpose:'Test',amount:900});
    await assert.rejects(books.bill(c,{...s,institutionId:row.accountId},id));
    await assert.rejects(books.bill(c,{...s,campusId:row.accountId},id));
    await books.review(c,s,row.profileId,{id,decision:'Approved',reason:'Fixture'});
    await books.budget(c,s,row.profileId,{category,amount:800});
    const before=BigInt(await books.float(c,s));
    await books.transfer(c,s,row.profileId,{day,reference:'FIX01',method:'Bank',amount:500});
    await books.transfer(c,s,row.profileId,{id,day,reference:'FIX02',method:'Petty cash',amount:300});
    await books.transfer(c,s,row.profileId,{day:'2041-02-06',reference:'FIX03',method:'Bank',amount:500});
    assert.equal(BigInt(await books.available(c,s,day)),before+200n);
    const report=await books.read(c,s,0,row.accountId,'');
    assert.equal(report.vendors[0].due,'600');
    assert.equal(report.budgets[0].actual,'900');
    assert.equal(report.journal.length,4);
    assert.equal(report.summary.reduce((n:number,x:{expense:string})=>n+Number(x.expense),0),900);
    console.log('Books: tenant and campus boundaries, partial vendor payment, float and expense recognition passed');
    const cur=(await c.query("SELECT (date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')-interval '1 month')::date::text d")).rows[0].d;
    const template=await books.create(c,s,row.profileId,row.accountId,{day:cur,vendor:'Fixture',category,bill:'RC01',purpose:'Test',amount:120});
    const bytes=Buffer.from('simulated evidence');
    await accounting.attach(c,s,template,row.profileId,'image/png',bytes,'sample');
    await assert.rejects(accounting.document(c,{...s,campusId:row.accountId},template,'sample'));
    assert.equal((await accounting.document(c,s,template,'sample')).content,bytes.toString('base64'));
    await books.review(c,s,row.profileId,{id:template,decision:'Approved',reason:'Reviewed'});
    await accounting.schedule(c,s,template,row.profileId,row.accountId);
    assert.ok((await accounting.generate(c,s.institutionId,s.campusId)).length);
    assert.equal((await accounting.generate(c,s.institutionId,s.campusId)).length,0);
    const results=await accounting.annual(c,s,'2040-04-01','2041-03-31');
    assert.equal(statements(results.rows).result,'-900');
    const out=await annual(c,{...s,campusId:null}, {...row,permissions:['fees.books.export']},'export',{});
    assert.ok('content' in out);
    const workbook=new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(out.content,'base64'));
    assert.equal(workbook.worksheets.length,3);
    assert.equal(workbook.worksheets[2].lastRow?.getCell(2).value,-9);
    await accounting.yearLock(c,s.institutionId);
    await accounting.close(c,s.institutionId,'2041-03-31',row.profileId,{});
    await c.query('SAVEPOINT closed');
    await assert.rejects(books.budget(c,s,row.profileId,{category,amount:900}),{code:'P6100'});
    await c.query('ROLLBACK TO closed');
    await accounting.reopen(c,s.institutionId,'2041-03-31',row.profileId,'Fixture');
    await books.budget(c,s,row.profileId,{category,amount:900});
    console.log('Encrypted evidence, recurring bills, balance sheet, close and reopen passed');
  }
  const event=await events.publish(c,row,row.profileId,{title:'Field trip '+Date.now(),category:'Trips',amount:10000,
    capacity:1,sections:[],description:'Test visit',event:'2030-03-01',deadline:'2030-02-10'},true);
  const state=async()=> (await events.list(c,row,row.student,event.id))[0];
  const actor={...row,tenantId:row.institutionId,roleCode:'PARENT',disabledFeatures:new Set(),
    permissions:['fees.view','fees.pay','circular.view']};
  const other=(await c.query(`SELECT st.id FROM students st JOIN auth_accounts a ON a.id=$3
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    AND NOT EXISTS(SELECT FROM student_parents p WHERE p.student_id=st.id
      AND (p.mobile_number=a.mobile OR p.mobile_lookup=contact_index(a.mobile))) LIMIT 1`,
    [row.institutionId,row.campusId,row.accountId])).rows[0];
  assert.ok(other);
  await assert.rejects(feeAction(c,actor,row,'consent',{studentId:other.id,collection:event.id,consent:true,amount:10000,mode:'live'}),/Fees unavailable/);
  const audience=await c.query(`SELECT ca.profile_id FROM fee_special_collections x JOIN circular_audience ca
    ON ca.circular_id=x.circular_id AND ca.campus_id=x.campus_id
    WHERE x.institution_id=$1 AND x.campus_id=$2 AND x.plan_id=$3`,[row.institutionId,row.campusId,event.id]);
  assert.equal(audience.rowCount,event.recipients);
  const notices=await c.query(`SELECT profile_id FROM notifications WHERE institution_id=$1 AND campus_id=$2
    AND title='New special collection' AND created_at>=transaction_timestamp()`,[row.institutionId,row.campusId]);
  assert.ok(notices.rows.every(n=>audience.rows.some(a=>a.profile_id===n.profile_id)));
  console.log('Unlinked student denied. Target profiles:',audience.rowCount,'queued:',notices.rowCount);
  assert.equal((await events.list(c,row,row.profileId,event.id)).length,0);
  assert.equal((await events.list(c,{...row,institutionId:row.campusId},row.student,event.id)).length,0);
  const initial=(await summary(c,row,row.student)).outstanding;
  await assert.rejects(issue(c,row,row.profileId,event.id,row.student));
  await events.respond(c,row,row.profileId,event.id,row.student,false);
  assert.equal((await state()).status,'Declined');
  const eventInvoice=await issue(c,row,row.profileId,event.id,row.student,true);
  await events.respond(c,row,row.profileId,event.id,row.student,true,eventInvoice);
  const hold=await reserve(c,row,eventInvoice,10000,'test',row);
  assert.equal((await state()).taken,1);
  assert.equal((await summary(c,row,row.student)).outstanding,initial);
  await apply(c,hold,null,'Expired');
  assert.equal((await state()).taken,0);
  const paid=await reserve(c,row,eventInvoice,10000,'live',row);
  await apply(c,paid,'plink_Special','Paid');
  assert.equal((await events.roster(c,row,event.id,1))[0].status,'Confirmed');
  assert.equal((await summary(c,row,row.student)).outstanding,initial);
  console.log('Special collection, consent, expiry, payment and roster passed');
  const plan=await create(c,row,row.profileId,'temporary-'+Date.now(),'2026-04-01',[{name:'Tuition',amount:12000}]);
  const invoice=await issue(c,row,row.profileId,plan,row.student);
  const {institutionId:school,campusId:campus,accountId:maker}=row;
  await c.query('SAVEPOINT family_trial');
  const preview=await bulk(c,row,plan,[]);
  assert.ok(preview.students>1&&preview.skipped===1);
  assert.equal(await bulk(c,row,plan,[],row.profileId),preview.invoices);
  assert.equal((await bulk(c,row,plan,[])).invoices,0);
  const sibling=(await c.query('SELECT id,student_id FROM fee_invoices WHERE institution_id=$1 AND campus_id=$2 AND plan_id=$3 AND student_id<>$4 LIMIT 1',
    [school,campus,plan,row.student])).rows[0];
  const part=await reserve(c,row,invoice,2000,'live',row,'legacy',null,12000);
  assert.equal(await apply(c,part,'plink_Partial','Paid'),'Paid');
  const wards=[row.student,sibling.student_id];
  assert.equal(Number((await family(c,row,wards,[invoice]))[0].balance),10000);
  const request={mode:'live',items:[{invoice,balance:10000,amount:4000},{invoice:sibling.id,balance:12000,amount:6000}]};
  await assert.rejects(familyAction(c,row,actor,[row.student],'familyCheckout',request));
  process.env.FEE_RAZORPAY_SCHOOLS=JSON.stringify({[school]:{key:'rzp_live_sample',secret:'sample',webhook:'mock-webhook-secret',allowLive:true}});
  const group=await familyAction(c,row,actor,wards,'familyCheckout',request);
  assert.ok(group.intent);
  assert.equal(Number(group.intent.amount),10000);
  assert.equal((await active(c,row,sibling.id))?.id,group.intent.id);
  assert.equal((await familyAction(c,row,actor,wards,'familyCheckout',request)).intent?.id,group.intent.id);
  for(let n=0;n<2;n++) assert.equal(await apply(c,group.intent,'plink_Family','Paid','pay_Family'),'Paid');
  const day=(await c.query("SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date::text AS day")).rows[0].day;
  const read=async()=>dashboard(await finance.snapshot(c,school,day));
  const batchData={lines:[{entity:'pay_Family',kind:'payment',day,amount:10000,net:9764,fee:236,tax:36,settlement:'setl_sample'}],
    settlements:[{id:'setl_sample',day,amount:9764,utr:'UTRTEST1',status:'processed'}]};
  for(let n=0;n<2;n++) await finance.importGateway(c,school,'legacy',batchData);
  const firstView=await read();
  assert.equal(firstView.lines.filter((r:any)=>r.reference==='pay_Family'&&!r.issue).length,1);
  assert.equal(firstView.totals.charges,200);
  assert.equal(firstView.totals.tax,36);
  const missing=firstView.items.find(r=>r.issue==='Missing bank credit')!;
  assert.ok(missing);
  await finance.note(c,school,day,row.profileId,missing.key,'Investigating','Checking statement');
  assert.equal((await read()).items.find(x=>x.key===missing.key)?.state,'Investigating');
  const bankRows=[{day,utr:'UTRTEST1',amount:9764}];
  assert.equal(await finance.bank(c,school,'legacy',bankRows,row.profileId),1);
  assert.equal(await finance.bank(c,school,'legacy',bankRows,row.profileId),0);
  const matched=await read();
  assert.ok(matched.deposits.some((r:any)=>r.utr==='UTRTEST1'&&!r.issue));
  assert.ok(!(await finance.snapshot(c,campus,day)).deposits.length);
  await finance.close(c,school,day,row.profileId,matched.version,{totals:matched.totals});
  assert.equal((await read()).status,'Closed');
  await finance.bank(c,school,'legacy',[{day,utr:'UTRTEST2',amount:125}],row.profileId);
  assert.equal((await read()).status,'Changed since close');
  console.log('Settlement, family matching, tax, bank deduplication, review and close passed');
  assert.equal((await receipts(c,row,invoice)).length,2);
  assert.equal((await receipts(c,row,sibling.id))[0].reference,'plink_Family');
  assert.equal((await receipts(c,row,sibling.id)).length,1);
  const remaining=await family(c,row,wards,[invoice,sibling.id]);
  assert.ok(remaining.length===2&&remaining.every(x=>Number(x.balance)===6000));
  const mismatch=await reserve(c,row,invoice,1000,'live',row,'legacy',null,6000,[{invoice:sibling.id,amount:2000,balance:7000}]);
  assert.equal(await apply(c,mismatch,'plink_Mismatch','Paid'),'Review');
  assert.equal((await receipts(c,row,invoice)).length,2);
  assert.equal((await receipts(c,row,sibling.id)).length,1);
  await c.query('ROLLBACK TO SAVEPOINT family_trial');
  console.log('Bulk duplicates, partial balance, linked invoices, retries and atomic review passed');
  const reviewer=(await c.query('SELECT account_id FROM auth_profiles WHERE institution_id=$1 AND account_id<>$2 LIMIT 1',[school,maker])).rows[0].account_id;
  await c.query('SAVEPOINT ledger_trial');
  const opening=await ledger.credit(c,row,row.student);
  await ledger.entry(c,row,row.student,row.profileId,'Advance',12000,'Cash','CASH-TEST','test');
  await assert.rejects(ledger.checkReference(c,row,'CASH-TEST'));
  await ledger.entry(c,row,row.student,row.profileId,'Applied',-4000,'Credit','TEST-APPLY','test',invoice);
  await collect(c,row,row.profileId,invoice,{method:'Credit',amount:4000,reference:'TEST-APPLY'});
  const invoiceState=async()=> (await invoices(c,row,row.student,'',1,invoice))[0];
  assert.equal(Number((await invoiceState()).balance),8000);
  assert.equal(await ledger.credit(c,row,row.student),opening+8000);
  const cashReport=await report(c,row,{kind:'Collections'},false);
  assert.ok(cashReport.entries?.some((x:unknown[])=>x.includes('CASH-TEST')&&x.includes(120)));
  assert.ok(!cashReport.entries?.some((x:unknown[])=>x.includes('TEST-APPLY')));
  await ledger.cancel(c,row,invoice,row.profileId,'test');
  await ledger.entry(c,row,row.student,row.profileId,'Cancellation',4000,'Credit','VOID-'+invoice,'test',invoice);
  assert.equal(await ledger.credit(c,row,row.student),opening+12000);
  assert.equal((await invoiceState()).cancelled,true);
  assert.equal(Number((await invoiceState()).balance),0);
  assert.equal((await ledger.statement(c,row,row.student,1,false)).rows[0].note,null);
  await c.query('ROLLBACK TO SAVEPOINT ledger_trial');
  await c.query('SAVEPOINT refund_trial');
  const original=await reserve(c,row,invoice,12000,'live',row);
  await apply(c,original,'plink_Refund','Paid');
  const admin=(await c.query('SELECT id FROM auth_profiles WHERE institution_id=$1 AND account_id=$2 LIMIT 1',[school,reviewer])).rows[0];
  const receipt=(await receipts(c,row,invoice))[0];
  const job=await ledger.requestRefund(c,row,invoice,row.profileId,{receipt:receipt.id,amount:2000,note:'test refund'});
  await assert.rejects(ledger.review(c,row,invoice,job,row.profileId,maker,true));
  await ledger.review(c,row,invoice,job,admin.id,reviewer,true);
  assert.equal((await invoiceState()).refunding,true);
  const claimed=await ledger.claim(c,job);
  assert.ok(claimed&&claimed.link==='plink_Refund'&&Number(claimed.amount)===2000);
  assert.equal(await ledger.claim(c,job),undefined);
  for(let n=0;n<2;n++) await ledger.finish(c,claimed,'Processed','pay_mock','rfnd_mock');
  assert.equal((await invoiceState()).refunding,false);
  assert.equal(Number((await invoiceState()).balance),2000);
  await c.query('ROLLBACK TO SAVEPOINT refund_trial');
  console.log('Advance, credit, cancel, independent approval and refund replay passed');
  const category='test-'+Date.now();
  const account=await vault.save(c,school,maker,{name:'secondary',mode:'test',fingerprint:'sample',suffix:'1234'},Buffer.from('test'));
  await assert.rejects(vault.decide(c,school,account,maker,true));
  await vault.decide(c,school,account,reviewer,true);
  assert.ok((await vault.catalog(c,school)).some(x=>x.id===account&&x.state==='Active'));
  assert.ok(!(await vault.catalog(c,campus)).some(x=>x.id===account));
  for(const alias of ['primary','secondary']){
    const id=await routes.propose(c,school,campus,category,alias,'sample',maker);
    const proposal=(await routes.rules(c,school,campus,true)).find(r=>r.id===id)!;
    assert.ok(proposal);
    assert.ok(!(await routes.rules(c,school,campus)).some(r=>r.id===id));
    await routes.review(c,school,proposal,reviewer,true);
    assert.deepEqual((await routes.rules(c,school,campus)).filter(r=>r.category===category).map(x=>x.merchant),[alias]);
    assert.ok(!(await routes.rules(c,campus,campus)).some(r=>r.id===id));
    if(alias==='primary') await reserve(c,row,invoice,12000,'test',row,alias,'sample');
  }
  assert.ok((await routes.categories(c,school,campus)).some((x:{name:string})=>x.name==='Tuition'));
  const trial=(await active(c,row,invoice))!;
  await assert.rejects(vault.retire(c,school,account));
  assert.equal(trial.merchant,'primary');
  assert.equal(trial.fingerprint,'sample');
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
