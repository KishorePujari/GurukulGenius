import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import {fetchProfiles,selectActiveProfile,getAuthContext,loginWithPassword,listUsersForManagement} from '../src/services/auth-service.js';
import {resolveTenantAccessFromToken} from '../src/services/tenant-access-service.js';
import {familyWards} from '../src/repositories/timetable.js';

assert.equal(env.NODE_ENV,'development');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(env.DATABASE_URL).hostname));
const client=await db.connect();
const query=db.query;
try{
  await client.query('BEGIN');
  // Exercise the real services against a single rollback-only connection.
  db.query=client.query.bind(client) as typeof db.query;
  const {rows:[school]}=await db.query(`SELECT i.id,array_agg(c.id) sites FROM institutions i
    JOIN campuses c ON c.institution_id=i.id AND c.is_active AND c.setup_stage='LIVE'
    WHERE i.fixture_data AND i.is_active AND i.launch_state='LIVE' GROUP BY i.id HAVING count(*)>1 LIMIT 1`);
  assert.ok(school,'A local multi-campus fixture is required');
  const password=randomUUID(),mobile='99'+String(Date.now()).slice(-10);
  const {rows:[account]}=await db.query(`INSERT INTO auth_accounts(mobile,password_hash,is_active,force_password_change)
    VALUES($1,crypt($2,gen_salt('bf')),true,false) RETURNING id`,[mobile,password]);
  const {rows:[root]}=await db.query(`INSERT INTO auth_profiles(account_id,institution_id,campus_id,display_name,profile_type)
    VALUES($1,$2,$3,'Context check','STAFF') RETURNING id`,[account.id,school.id,school.sites[0]]);
  await db.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary)
    SELECT $1,id,role_code='TEACHER' FROM roles WHERE role_code IN ('TEACHER','PARENT','SUPER_ADMIN')`,[root.id]);
  await db.query(`INSERT INTO auth_profile_campuses(profile_id,campus_id) VALUES($1,$2),($1,$3)`,
    [root.id,school.sites[0],school.sites[1]]);
  await db.query('SELECT split_profile_contexts($1)',[root.id]);
  const profiles=await fetchProfiles(account.id);
  assert.equal(profiles.length,6);
  assert.ok(profiles.every(p=>p.roleCodes.length===1&&p.tenantId===school.id));
  const login=await loginWithPassword({mobile,password});
  assert.ok(login.ok&&!login.otpRequired);
  const token=login.token;
  assert.equal(login.activeProfile.profileId,root.id);
  const foreign=await db.query('SELECT id FROM auth_profiles WHERE account_id<>$1 AND institution_id<>$2 AND is_active LIMIT 1',[account.id,school.id]);
  assert.equal((await selectActiveProfile({token,profileId:foreign.rows[0]?.id??randomUUID()})).ok,false);
  const admin=profiles.find(p=>p.roleCode==='SUPER_ADMIN')!;
  assert.ok((await selectActiveProfile({token,profileId:admin.profileId})).ok);
  const users=await listUsersForManagement({token,institutionId:school.id,search:mobile,roleCode:'PARENT',campusId:school.sites[1]});
  assert.ok(users.ok&&users.users.length===1&&users.users[0].roleCodes.length===3);
  const family=profiles.find(p=>p.roleCode==='PARENT'&&p.campusId===school.sites[1])!;
  assert.ok((await selectActiveProfile({token,profileId:family.profileId})).ok);
  const parent=await resolveTenantAccessFromToken({token});
  assert.ok(parent.ok);
  assert.deepEqual(parent.access.roleCodes,['PARENT']);
  assert.deepEqual(parent.access.allowedCampusIds,[family.campusId]);
  assert.ok(!parent.access.permissions.includes('attendance.manage'));
  assert.deepEqual(await familyWards(school.id,parent.access),[]);
  assert.equal((await fetchProfiles(account.id))[0].profileId,family.profileId);
  await db.query('SELECT split_profile_contexts($1)',[root.id]);
  assert.equal((await getAuthContext({token})).ok,false);
  assert.equal((await fetchProfiles(account.id)).length,1);
  console.log('Profile selection, management, campus, role, ownership and revocation passed');
}finally{
  db.query=query;
  await client.query('ROLLBACK');
  client.release();
  await db.end();
}
