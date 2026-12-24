import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {changeMessage,changeScopes} from '../src/services/mobile-changes.js';
import {claim,expand,settle} from '../src/repositories/mobile-changes.js';

test('silent invalidations carry only an opaque hint and require workflow permissions',()=>{
  assert.deepEqual(changeScopes('TEACHER',['attendance.manage','homework.view','noticeboard.view'],
    new Set(['DIGITAL_NOTICE_BOARD'])),['roster']);
  assert.deepEqual(changeScopes('PARENT',['attendance.manage','library.manage','homework.view'],new Set()),['homework']);
  const row={institution:'school',profile:'profile',device:'mobile',scope:'notices',token:'token',generation:'event',attempts:1};
  const msg=changeMessage(row);
  assert.equal(msg.data?.gg_sync,'changes-v1');
  assert.match(msg.data!.gg_refresh,/^notices:[a-f0-9]{32}:[a-f0-9]{32}$/);
  assert.equal(msg.notification,undefined);
  assert.deepEqual(msg.apns?.payload.aps,{contentAvailable:true});
  assert.throws(()=>changeMessage({...row,scope:'unknown'}));
});

test('transactional capture, tenant isolation, coalescing, lease, supersession and retry',
  {skip:process.env.TEST_CHANGE_DB!=='1'},async()=>{
  const c=await db.connect();
  try{
    await c.query('BEGIN');
    const {rows:[actor]}=await c.query(`SELECT p.institution_id school,p.id,p.account_id,r.role_code
      FROM auth_profiles p JOIN institutions i ON i.id=p.institution_id
      JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
      JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
      JOIN roles r ON r.id=pr.role_id AND r.role_code='TEACHER' AND r.is_active
      WHERE i.is_active AND p.is_active AND (i.fixture_data OR i.code='GURU') LIMIT 1`);
    assert.ok(actor,'Requires a local fixture teacher');
    const school=actor.school;
    await c.query(`UPDATE institutions SET fixture_data=false,code='TEST97',name='Test97' WHERE id=$1`,[school]);
    await c.query('DELETE FROM mobile_change_events WHERE institution_id=$1',[school]);
    await c.query('DELETE FROM mobile_change_delivery WHERE institution_id=$1',[school]);
    await c.query('UPDATE notification_device_tokens SET is_active=false WHERE institution_id=$1',[school]);
    await c.query(`INSERT INTO notification_device_tokens(institution_id,profile_id,account_id,platform,token,device_meta_json)
      VALUES($1,$2,$3,'ANDROID',$4,'{"changeRole":"TEACHER","changeScopes":["notices","roster"]}')`,
      [school,actor.id,actor.account_id,randomUUID()]);
    await c.query('SAVEPOINT before_write');
    const roster=async()=>c.query(`UPDATE students SET full_name=full_name WHERE institution_id=$1
      AND id IN (SELECT id FROM students WHERE institution_id=$1 LIMIT 2)`,[school]);
    assert.ok((await roster()).rowCount);
    await c.query('ROLLBACK TO before_write');
    assert.equal(await expand('LOCAL',c,school),0);
    const {rows:[notice]}=await c.query(`INSERT INTO circulars(institution_id,circular_code,title)
      VALUES($1,$2,'Test') RETURNING id`,[school,'NTC-'+randomUUID()]);
    await c.query(`INSERT INTO circular_audience(circular_id,audience_type,role_code) VALUES($1,'ROLE','TEACHER')`,[notice.id]);
    assert.equal(await expand('LOCAL',c,school),0);
    const publish=()=>c.query(`UPDATE circulars SET status='PUBLISHED' WHERE id=$1 AND institution_id=$2`,[notice.id,school]);
    await publish();
    await publish();
    assert.equal(await expand('LOCAL',c,randomUUID()),0);
    assert.equal(await expand('LOCAL',c,school),1);
    const leased=await claim('LOCAL',c,school);
    assert.equal(leased.length,1);
    assert.equal(leased[0].scope,'notices');
    assert.equal((await claim('LOCAL',c,school)).length,0);
    await publish();
    await expand('LOCAL',c,school);
    await settle(leased,[true],c);
    const next=await claim('LOCAL',c,school);
    assert.equal(next.length,1);
    assert.notEqual(next[0].generation,leased[0].generation);
    await settle(next,[false],c);
    assert.equal((await claim('LOCAL',c,school)).length,0);
    await c.query('UPDATE mobile_change_delivery SET due=now() WHERE institution_id=$1',[school]);
    const retry=await claim('LOCAL',c,school);
    assert.equal(retry[0].attempts,2);
    await settle(retry,[true],c);
    await c.query(`UPDATE circular_audience SET role_code='PARENT' WHERE circular_id=$1`,[notice.id]);
    await expand('LOCAL',c,school);
    const removed=await claim('LOCAL',c,school);
    assert.equal(removed.length,1,'previous audience needs a removal refresh');
    await settle(removed,[true],c);
    await publish();
    await expand('LOCAL',c,school);
    assert.equal((await claim('LOCAL',c,school)).length,0,'teacher must not receive parent notice');
    await roster();
    assert.ok(await expand('LOCAL',c,school));
    // Exercise installed triggers only on this fixture's rows.
    const tables=await c.query(`SELECT tgrelid::regclass::text AS tbl FROM pg_trigger WHERE tgname='mobile_change'`);
    for(const {tbl} of tables.rows){
      assert.match(tbl,/^[a-z_]+$/);
      if(['circular_audience','campus_course_sections','staff_teaching_assignments'].includes(tbl))continue;
      await c.query(`UPDATE ${tbl} SET institution_id=institution_id WHERE institution_id=$1
        AND ctid=(SELECT ctid FROM ${tbl} WHERE institution_id=$1 LIMIT 1)`,[school]);
    }
  }finally{
    await c.query('ROLLBACK');
    c.release();
    await db.end();
  }
});
