import assert from 'node:assert/strict';
import { randomBytes, randomUUID, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { facts, recordChange } from '../src/repositories/readiness.js';
import { evaluate } from '../src/services/readiness.js';
import { fetchProfiles } from '../src/services/auth-service.js';
import { db } from '../src/db.js';
import { provision, rotate, claim, SetupConflict, saveDraft, openDraft } from '../src/repositories/onboarding.js';
import { starters, schoolSchema } from '../src/services/onboarding.js';

const client = await db.connect();
try {
  await client.query('BEGIN');
  for (const file of ['083_tenant_routing','084_institution_onboarding','085_institution_readiness']) {
    const migration = await readFile('sql/migrations/'+file+'.sql','utf8');
    await client.query(migration);
    await client.query(migration);
  }
  const actor = (await client.query('SELECT account_id AS "accountId", id AS "profileId", institution_id AS "tenantId",campus_id AS "campusId" FROM auth_profiles LIMIT 1')).rows[0];
  const mobile = '9'+randomInt(100000000,999999999);
  const password = randomUUID();
  for (const existing of [false,true]) {
    const requestId = randomUUID();
    const school = schoolSchema.parse({requestId,name:'Test '+requestId,shortName:'Test',address:'Main Road',
      city:'Test',state:'Test',pin:'500001',adminName:'Test Admin',mobile,template:'PRIMARY',
      startDate:'2026-04-01',endDate:'2027-03-31',daily:true,
      boardId:(await client.query('SELECT id FROM product_boards WHERE is_active LIMIT 1')).rows[0]?.id});
    const digest = randomBytes(32).toString('hex');
    if(existing){
      school.campuses=[{campusName:'North',address:'North Road',city:'Test',state:'Test',pin:'500002'}];
      const draft={...school,revision:0,step:2};
      assert.equal(await saveDraft(client,actor,draft),1);
      for(const key of ['profileId','tenantId','accountId','campusId']){
        await assert.rejects(openDraft({...actor,[key]:randomUUID()},requestId,client),SetupConflict);
      }
      assert.deepEqual((await openDraft(actor,requestId,client)).campuses,school.campuses);
      school.revision=await saveDraft(client,actor,{...draft,revision:1});
      assert.equal(school.revision,2);
      await assert.rejects(saveDraft(client,actor,{...draft,revision:1}),SetupConflict);
      await assert.rejects(provision(client,actor,{...school,revision:1},starters[1],'STALE',null,digest),SetupConflict);
    }
    const create = () => provision(client,actor,school,starters[1],'T'+requestId.slice(0,8),null,digest);
    const initial = await create();
    assert.equal(initial.replayed,false);
    await assert.rejects(openDraft(actor,requestId,client),SetupConflict);
    const id = initial.job.institutionId;
    const inspect = async () => evaluate(await facts(client,id,true),true);
    assert.equal((await inspect()).state,'ONBOARDING');
    assert.equal((await create()).replayed,true);
    const counts = await client.query(`SELECT count(*)::int AS sections FROM onboarding_jobs j
      JOIN campus_course_offerings o ON o.institution_id=j.institution_id
      JOIN campus_course_sections s ON s.campus_course_offering_id=o.id WHERE j.id=$1`,[requestId]);
    assert.equal(counts.rows[0].sections,existing?10:5);
    const replacement = randomBytes(32).toString('hex');
    await rotate(client,actor,requestId,replacement);
    const accept = (hash:string) => claim(client,hash,mobile,password,existing,'DEMO');
    await assert.rejects(accept(digest),SetupConflict);
    await accept(replacement);
    await assert.rejects(accept(replacement),SetupConflict);
    assert.deepEqual((await inspect()).actions,['REVIEW']);
    await recordChange(client,actor,id,'ONBOARDING','ONBOARDING','REVIEW',0);
    assert.equal((await inspect()).state,'READY');
    await assert.rejects(recordChange(client,actor,id,'ONBOARDING','LIVE','LAUNCH',0),SetupConflict);
    const admin = (await client.query('SELECT id,account_id FROM auth_profiles WHERE institution_id=$1',[id])).rows[0];
    assert.equal((await client.query('SELECT FROM auth_profile_campuses WHERE profile_id=$1',[admin.id])).rowCount,existing?2:1);
    const visible = async () => (await fetchProfiles(admin.account_id,client)).some(p=>p.tenantId===id);
    assert.equal(await visible(),true);
    const role = async (code:string) => client.query(`UPDATE auth_profile_roles SET role_id=(SELECT id FROM roles WHERE role_code=$1)
      WHERE profile_id=$2`,[code,admin.id]);
    await role('TEACHER');
    assert.equal(await visible(),false);
    assert.equal((await inspect()).state,'ONBOARDING');
    await role('SUPER_ADMIN');
    await recordChange(client,actor,id,'ONBOARDING','LIVE','LAUNCH',1);
    await role('TEACHER');
    assert.equal(await visible(),true);
    await role('SUPER_ADMIN');
    assert.equal((await inspect()).state,'LIVE');
    await recordChange(client,actor,id,'LIVE','SUSPENDED','SUSPEND',2);
    assert.equal((await inspect()).state,'SUSPENDED');
    assert.equal(await visible(),false);
    assert.equal((await fetchProfiles(admin.account_id,client)).length,existing?1:0);
    await recordChange(client,actor,id,'SUSPENDED','LIVE','RESUME',3);
  }
  const result = await client.query(`SELECT count(distinct p.institution_id)::int AS schools, count(distinct a.id)::int AS accounts
    FROM auth_accounts a JOIN auth_profiles p ON p.account_id=a.id JOIN auth_profile_roles pr ON pr.profile_id=p.id
    JOIN roles r ON r.id=pr.role_id WHERE a.mobile=$1 AND r.role_code='SUPER_ADMIN'`,[mobile]);
  assert.deepEqual(result.rows[0],{schools:2,accounts:1});
  console.log('Onboarding checks passed');
} finally {
  await client.query('ROLLBACK');
  client.release();
  await db.end();
}
