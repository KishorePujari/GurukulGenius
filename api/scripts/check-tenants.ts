import {once} from 'node:events';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {app} from '../src/server.js';

const fixture=process.env.RELEASE_FIXTURE;
assert.ok(fixture && /^\/tmp\/gg-ci-\w+$/.test(fixture) && process.env.NODE_ENV==='test');
assert.equal((await db.query('SHOW data_directory')).rows[0].data_directory.replace(/^\/private/,'').replace(/\/$/,''),fixture+'/data');
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const address=server.address();
assert.ok(address && typeof address!=='string');
const base='http://127.0.0.1:'+address.port+'/v1/';
async function request(path:string,token='',body?:object,status=200){
  const res=await fetch(base+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body?JSON.stringify(token && !path.startsWith('onboarding/')?{...body,token}:body):undefined});
  const json=await res.json().catch(()=>({}));
  assert.equal(res.status,status,path+' returned '+res.status+' '+(json.error||''));
  if(status===200)assert.equal(json.ok,true);
  return json;
}
async function school(code:string){
  const id=randomUUID(),campus=randomUUID();
  await db.query('INSERT INTO institutions(id,code,name) VALUES($1,$2,$2)',[id,code]);
  await db.query('INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,$3,$3)',[campus,id,code]);
  return {institutionId:id,campusId:campus};
}
async function login(s:Awaited<ReturnType<typeof school>>,role:string,mobile:string){
  const password=randomUUID(),account=randomUUID(),profile=randomUUID();
  await db.query(`INSERT INTO auth_accounts(id,mobile,password_hash,password_state,force_password_change,is_mobile_verified)
    VALUES($1,$2,crypt($3,gen_salt('bf')),'USER_SET',false,true)`,[account,mobile,password]);
  await db.query(`INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default)
    VALUES($1,$2,$3,$4,$5,$6,true)`,[profile,account,s.institutionId,s.campusId,role,role==='PARENT'?'PARENT':'SYSTEM']);
  assert.equal((await db.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code=$2`,[profile,role])).rowCount,1);
  const {token}=await request('auth/login','',{mobile,password});
  assert.ok(token);
  const context=await request('auth/me/bootstrap',token);
  assert.equal(context.activeProfile.tenantId,s.institutionId);
  return token;
}
try {
  await request('ready');
  const a=await school('E2E_A'),b=await school('E2E_B');
  const owner=await login(a,'SUPER_ADMIN','9000000011');
  const other=await login(b,'SUPER_ADMIN','9000000012');
  const parent=await login(a,'PARENT','9000000013');
  const draft={...a,title:'School A announcement',contentText:'Private to A',targetRoles:['PARENT']};
  const {noticeId}=await request('notices/upsert',owner,draft);
  assert.ok(noticeId);
  const detail='notices/'+noticeId;
  await request(detail,parent,undefined,404);
  await request('notices/upsert',parent,draft,403);
  await request('notices/publish',owner,{institutionId:a.institutionId,noticeId});
  assert.equal((await request(detail,parent)).row.title,draft.title);
  assert.equal((await request('notices',parent)).total,1);
  assert.equal((await request('notices',other)).total,0);
  await request(detail,other,undefined,404);
  await request(detail+'?institutionId='+a.institutionId,other,undefined,403);
  await request('notices/archive',other,{institutionId:a.institutionId,noticeId},403);
  assert.equal((await request(detail,parent)).row.status,'PUBLISHED');
  await request('notices/archive',owner,{institutionId:a.institutionId,noticeId});
  assert.equal((await request('notices',parent)).total,0);
  await request('auth/logout',parent,{});
  await request('notices',parent,undefined,401);
  const ceo=await login(await school('E2E_PLATFORM'),'COMPANY_CEO','9000000014');
  const pilot=await school('PILOT_A'),second=await school('PILOT_B');
  await db.query("UPDATE institutions SET launch_state='ONBOARDING' WHERE id IN ($1,$2)",[pilot.institutionId,second.institutionId]);
  const path='onboarding/schools/'+pilot.institutionId+'/readiness';
  await request(path,owner,undefined,403);
  const {school:before}=await request(path,ceo);
  assert.ok(before.checks.find((c:any)=>c.label.includes('No known demo')).done);
  await db.query('UPDATE institutions SET fixture_data=true WHERE id=$1',[second.institutionId]);
  const contaminated=await request(path,ceo);
  assert.equal(contaminated.school.checks.find((c:any)=>c.label.includes('No known demo')).done,false);
  await db.query('UPDATE institutions SET fixture_data=false WHERE id=$1',[second.institutionId]);
  const change={action:'ACCEPT',item:'android',reference:'QA-123',release:before.pilot.release,version:before.version};
  await request(path,ceo,{...change,release:'other'},409);
  await request(path,ceo,{...change,reference:'private note'},400);
  const {school:after}=await request(path,ceo,change);
  assert.ok(after.pilot.items.some((i:any)=>i.reference==='QA-123'));
  await request(path,ceo,change,409);
  await request(path,ceo,{action:'LAUNCH',version:after.version,release:change.release},409);
  const otherPilot=await request(path.replace(pilot.institutionId,second.institutionId),ceo);
  assert.ok(otherPilot.school.pilot.items.every((i:any)=>!i.reference));
  const revoked=await request(path,ceo,{...change,version:after.version,reference:null});
  assert.ok(revoked.school.pilot.items.every((i:any)=>!i.reference));
  console.log('Pilot approval, stale build/version, launch blocking and isolation passed');
  console.log('Gateway authentication, notice lifecycle, role and tenant isolation, logout passed');
}finally{
  server.close();
  await db.end();
}
