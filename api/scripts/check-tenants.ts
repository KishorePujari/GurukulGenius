import {once} from 'node:events';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {app} from '../src/server.js';
import {boundaries,endpoints} from './endpoint-boundaries.js';
import {assignmentsForDuty,dutyCount,publishedEvents} from '../src/repositories/offline-data.js';
import {resolveTenantAccessFromToken,resolveProfileAccess} from '../src/services/tenant-access-service.js';
import {sharedBinding} from '../src/services/feature-policy.js';
import {resetFixtureBuckets} from '../src/middleware/rate-limit.js';
import {stopInboxSignals} from '../src/services/inbox-events.js';

const fixture=process.env.RELEASE_FIXTURE;
assert.ok(fixture && /^\/tmp\/gg-ci-\w+$/.test(fixture) && process.env.NODE_ENV==='test');
assert.equal((await db.query('SHOW data_directory')).rows[0].data_directory.replace(/^\/private/,'').replace(/\/$/,''),fixture+'/data');
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
const address=server.address();
assert.ok(address && typeof address!=='string');
const base='http://127.0.0.1:'+address.port+'/v1/';
async function request(path:string,token='',body?:object,status=200,method=body?'POST':'GET'){
  const url=path.startsWith('/')?new URL(path,base):new URL(base+path);
  assert.equal(url.origin,new URL(base).origin);
  const res=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body?JSON.stringify(token && !path.startsWith('onboarding/')&&path!=='enrollment/wards'&&path!=='sync-telemetry/download'&&path!=='/v1/attendance/offline-roster'?{...body,token}:body):undefined});
  const json=await res.json().catch(()=>({}));
  assert.equal(res.status,status,path.split('?')[0]+' returned '+res.status+' '+(json.error||''));
  if(status===200)assert.equal(json.ok,true);
  return json;
}
async function school(code:string){
  const id=randomUUID(),campus=randomUUID();
  await db.query('INSERT INTO institutions(id,code,name) VALUES($1,$2,$2)',[id,code]);
  await db.query('INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,$3,$3)',[campus,id,code]);
  return {institutionId:id,campusId:campus};
}
async function fixtureProfile(s:Awaited<ReturnType<typeof school>>,role:string,mobile:string){
  const password=randomUUID(),account=randomUUID(),profile=randomUUID();
  await db.query(`INSERT INTO auth_accounts(id,mobile,password_hash,password_state,force_password_change,is_mobile_verified)
    VALUES($1,$2,crypt($3,gen_salt('bf')),'USER_SET',false,true)`,[account,mobile,password]);
  await db.query(`INSERT INTO auth_profiles(id,account_id,institution_id,campus_id,display_name,profile_type,is_default)
    VALUES($1,$2,$3,$4,$5,$6,true)`,[profile,account,s.institutionId,s.campusId,role,role==='PARENT'?'PARENT':'SYSTEM']);
  assert.equal((await db.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code=$2`,[profile,role])).rowCount,1);
  return {accountId:account,activeProfile:{profileId:profile,roleCode:role,tenantId:s.institutionId,campusId:s.campusId},password};
}
async function login(s:Awaited<ReturnType<typeof school>>,role:string,mobile:string){
  const {password}=await fixtureProfile(s,role,mobile);
  const {token}=await request('auth/login','',{mobile,password});
  assert.ok(token);
  const context=await request('auth/me/bootstrap',token);
  assert.equal(context.activeProfile.tenantId,s.institutionId);
  return token;
}
async function roleMatrix(){
  const s=await school('POLICY_MATRIX'),foreign=await school('POLICY_OTHER');
  const sibling=randomUUID();
  const yearId=randomUUID();
  await db.query(`INSERT INTO institution_academic_years(id,institution_id,year_code,display_name,start_date,end_date)
    VALUES($1,$2,'2026','Matrix year','2026-04-01','2027-03-31')`,[yearId,s.institutionId]);
  await db.query("INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,'SECOND','Second')",[sibling,s.institutionId]);
  const boardOwner=await login(s,'SUPER_ADMIN','9100010101');
  const boardDraft={...s,title:'Matrix notice',contentText:'Synthetic announcement',requiresAcknowledgement:true};
  const makeNotice=async(campusId:string)=>(await request('notices/upsert',boardOwner,{...boardDraft,campusId})).noticeId;
  const siblingNotice=await makeNotice(sibling);
  const circular=async(extra:object)=>(await request('circulars/upsert',boardOwner,{...boardDraft,status:'PUBLISHED',...extra})).circularId;
  const announcement=await circular({});
  const unpublished=await circular({status:'DRAFT'});
  const hidden=await circular({targetRoles:['COMPANY_CEO']});
  const adjacent=await circular({campusId:sibling});
  const poll={circularType:'POLL',responseMode:'SINGLE_SELECT',requiresResponse:true,
    responseOptions:[{optionLabel:'First'},{optionLabel:'Second'}]};
  const pollId=await circular(poll),otherPollId=await circular(poll);
  const option=async(id:string)=>(await db.query(`SELECT o.id FROM circular_response_options o
    JOIN circulars c ON c.id=o.circular_id WHERE c.institution_id=$1 AND c.id=$2 LIMIT 1`,[s.institutionId,id])).rows[0].id;
  const validOption=await option(pollId),unrelatedOption=await option(otherPollId);
  const foreignOwner=await login(foreign,'SUPER_ADMIN','9100010102');
  const foreignNotice=(await request('notices/upsert',foreignOwner,{...boardDraft,...foreign})).noticeId;
  const sample=randomUUID(),otherSchool=randomUUID(),otherCampus=randomUUID();
  const guardian=await fixtureProfile(s,'PARENT','9100010111');
  await fixtureProfile(s,'PARENT','9100010112');
  const responder=await fixtureProfile(s,'PRINCIPAL','9100010113');
  const adjacentUser=await fixtureProfile({...s,campusId:sibling},'PARENT','9100010114');
  const external=await fixtureProfile(foreign,'PARENT','9100010115');
  const template=async(school:string,campus:string)=>{
    const id=randomUUID();
    await db.query(`INSERT INTO notification_templates(id,institution_id,campus_id,template_code,template_name,channel_type,body_template)
      VALUES($1,$2,$3,$4,'Matrix','IN_APP','Fixture only')`,[id,school,campus,id]);
    return id;
  };
  const localTemplate=await template(s.institutionId,s.campusId),externalTemplate=await template(foreign.institutionId,foreign.campusId);
  const adjacentTemplate=await template(s.institutionId,sibling);
  const siblingRule=await request('notifications/reminder-rules',boardOwner,{
    campusId:sibling,ruleCode:'SIBLING_TEST',ruleName:'Other campus',ruleType:'CUSTOM',
    targetRoles:['PRINCIPAL'],isEnabled:false
  },200,'PUT');
  const employee=randomUUID(),outsideEmployee=randomUUID(),foreignEmployee=randomUUID(),unassigned=randomUUID();
  for(const [id,schoolId,campus] of [[employee,s.institutionId,s.campusId],[outsideEmployee,s.institutionId,sibling],
    [foreignEmployee,foreign.institutionId,foreign.campusId],[unassigned,s.institutionId,null]]){
    await db.query(`INSERT INTO staff(id,institution_id,primary_campus_id,first_name,full_name,staff_unique_id)
      VALUES($1,$2,$3,'Fixture','Fixture Staff',$4)`,[id,schoolId,campus,id!.slice(0,10)]);
  }
  for(const [id,schoolId,campus] of [[sample,s.institutionId,s.campusId],[otherCampus,s.institutionId,sibling],
    [otherSchool,foreign.institutionId,foreign.campusId]]){
    await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
      VALUES($1,$2,$3,$4,'Student','Matrix Test')`,[id,schoolId,campus,id.slice(0,10)]);
  }
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9100010111')",[sample]);
  const courseId=randomUUID();
  await db.query("INSERT INTO institution_courses(id,institution_id,course_code,course_name) VALUES($1,$2,'MATRIX','Matrix class')",[courseId,s.institutionId]);
  const makeRegister=async(campus:string,student:string)=>{
    const sectionId=randomUUID(),sessionId=randomUUID();
    await db.query(`WITH offering AS (
      INSERT INTO campus_course_offerings(institution_id,campus_id,course_id,academic_year_id)
      VALUES($1,$2,$3,$4) RETURNING id)
      INSERT INTO campus_course_sections(id,campus_id,course_id,section_name,campus_course_offering_id)
      SELECT $5,$2,$3,'Matrix',id FROM offering`,[s.institutionId,campus,courseId,yearId,sectionId]);
    await db.query(`INSERT INTO attendance_sessions(id,institution_id,campus_id,academic_year_id,campus_course_section_id,attendance_date)
      VALUES($1,$2,$3,$4,$5,'2026-06-03')`,[sessionId,s.institutionId,campus,yearId,sectionId]);
    await db.query("INSERT INTO attendance_entries(institution_id,session_id,student_id,status) VALUES($1,$2,$3,'PRESENT')",
      [s.institutionId,sessionId,student]);
    return {sectionId,sessionId};
  };
  const localClass=await makeRegister(s.campusId,sample),otherClass=await makeRegister(sibling,otherCampus);
  const privateWork=randomUUID(),neighborWork=randomUUID();
  await db.query(`INSERT INTO homework(id,institution_id,campus_id,course_id,section_id,title,due_at,status,assigned_by_profile_id)
    VALUES ($1,$2,$3,$4,$5,'Private','2026-06-05','DRAFT',$6),($7,$2,$8,$4,$9,'Sibling','2026-06-05','PUBLISHED',$6)`,
    [privateWork,s.institutionId,s.campusId,courseId,localClass.sectionId,responder.activeProfile.profileId,neighborWork,sibling,otherClass.sectionId]);
  const adminPaths=endpoints(app).filter(k=>/^POST \/v1\/(governance|accreditation|store(?:\/assets)?|facilities|fees\/(accounts|finance|books)|executive)\/\w+$/.test(k)
    &&!k.endsWith('/accounts/register')&&!k.endsWith('/finance/sync'));
  const roots:Record<string,string[]>={
    academics:['academics.view','academics.manage'],attendance:['attendance.view','attendance.manage'],
    fees:['fees.view','fees.manage'],students:['students.view','students.manage'],
    transport:['transport.view','transport.manage'],'hr-staff':['hr.view','hr.manage'],
    masters:['masters.view','masters.manage','access_control.manage'],
    bot:['support.bot.use','support.manage','access_control.manage']
  };
  let verified=0,scopeChecks=0;
  const roles=(await db.query('SELECT role_code FROM roles WHERE is_active ORDER BY role_code')).rows;
  const protectedPaths=await boundaries(app,roles.map(r=>r.role_code),s.institutionId,foreign.institutionId);
  const familyPaths=protectedPaths.filter(k=>/^POST \/v1\/(lms|planning|support|school-health|hostel|visitor|alumni|surveys|giving|library|transport|timetable|exams)\/\w+$/.test(k)
    && !/^POST \/v1\/(giving\/(check|checkout)|transport\/live|timetable\/(generate|recommend))$/.test(k));
  const bindings=(await db.query(`SELECT upper(c.feature_code) AS feature_code,c.allow_institution_override,lower(p.permission_code) AS permission_code FROM product_capabilities c
    LEFT JOIN capability_permission_map m ON m.capability_id=c.id AND m.is_active
    LEFT JOIN rbac_permissions p ON p.id=m.permission_id AND p.is_active WHERE c.is_active`)).rows;
  const codes=new Set(bindings.map(r=>r.feature_code));
  assert(roles.length&&codes.size);
  const missingByModule=new Map<string,number>();
  const profiles=[];
  for(const {role_code:role} of roles){
    resetFixtureBuckets();
    const mobile=String(9100000000+profiles.length);
    const ctx=await fixtureProfile(s,role,mobile);
    const grants=(await db.query(`SELECT p.permission_code FROM roles r JOIN rbac_role_permissions m ON m.role_id=r.id
      JOIN rbac_permissions p ON p.id=m.permission_id WHERE r.role_code=$1 AND m.is_active AND p.is_active`,[role])).rows;
    const raw=new Set(grants.map(g=>g.permission_code.toLowerCase()));
    const result=await resolveProfileAccess({},ctx);
    assert(result.ok,role);
    for(const permission of result.access.permissions)assert(raw.has(permission),role+' extra grant '+permission);
    const company=['COMPANY_CEO','COMPANY_ASSOCIATE'].includes(role);
    assert.equal(result.access.isCompanyRole,company,role);
    const allCampuses=company||['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(role);
    assert.equal((await resolveProfileAccess({targetCampusId:sibling},ctx)).ok,allCampuses,role);
    assert.equal((await resolveProfileAccess({targetCampusId:foreign.campusId},ctx)).ok,false,role);
    assert.equal((await resolveProfileAccess({},{...ctx,accountId:randomUUID()})).ok,false,role);
    assert.equal((await resolveProfileAccess({},{...ctx,activeProfile:{...ctx.activeProfile,roleCode:'UNASSIGNED'}})).ok,false);
    // Fixture-only sessions avoid the interactive login limiter; handlers still resolve the real session.
    const token=randomUUID(),hash=(v:string)=>createHash('sha256').update(v).digest('hex');
    await db.query(`INSERT INTO auth_sessions(account_id,active_profile_id,access_token_hash,refresh_token_hash,expires_at,refresh_expires_at)
      VALUES($1,$2,$3,$4,now()+interval '30 minutes',now()+interval '1 hour')`,
      [ctx.accountId,ctx.activeProfile.profileId,hash(token),hash(randomUUID())]);
    const has=(code:string)=>result.access.permissions.includes(code);
    const decisions=new Map<string,number>(),campusChecks=new Set<string>();
    const profileId=ctx.activeProfile.profileId;
    const decision=async(method:string,path:string,allowed:boolean,body?:object,pattern=path.split('?')[0])=>{
      const status=allowed?200:403;
      const out=await request(path,token,body,status,method);
      decisions.set(method+' '+pattern,status);
      return out;
    };
    const canSend=has('notifications.send')||has('notifications.manage');
    const admin=allCampuses||role==='CAMPUS_ADMIN';
    const inst='/v1/institution/',schoolAdmin=company&&(has('institution.manage')||has('access_control.manage'));
    const campusAdmin=allCampuses&&(has('campus.manage')||has('access_control.manage'));
    const campusRead=campusAdmin||allCampuses&&has('campus.read');
    const yearEdit=admin&&['institution.manage','campus.manage','access_control.manage'].some(has);
    const currentYear={institutionId:s.institutionId,academicYearId:yearId};
    const targetYear='?institutionId='+s.institutionId+'&academicYearId='+yearId;
    await decision('GET',inst+'institutions',schoolAdmin||company&&has('institution.read'));
    await decision('GET',inst+'campuses'+targetYear,campusRead);
    await decision('GET',inst+'campuses/course-structure'+targetYear+'&campusId='+s.campusId,campusRead);
    await decision('GET',inst+'academic-years?institutionId='+s.institutionId,yearEdit||admin&&(has('campus.read')||has('institution.read')));
    await decision('PATCH',inst+'institutions/status',schoolAdmin,{institutionId:s.institutionId,isActive:true});
    await decision('PATCH',inst+'campuses/status',campusAdmin,{...s,isActive:true});
    if(campusAdmin){
      await request(inst+'campuses/status',token,{...s,campusId:sibling,isActive:false},200,'PATCH');
      await request(inst+'campuses/status',token,{...s,campusId:sibling,isActive:true},200,'PATCH');
    }
    await request(inst+'campuses/status',token,{...s,campusId:foreign.campusId,isActive:false},403,'PATCH');
    campusChecks.add('PATCH '+inst+'campuses/status');
    if(!schoolAdmin){
      await decision('POST',inst+'institutions/upsert',false,{institutionId:s.institutionId,code:'MATRIX',name:'Matrix'});
      await decision('POST',inst+'institutions/logo/upload',false,{institutionId:s.institutionId,mimeType:'image/png',dataBase64:'A'.repeat(32)});
    }
    if(!campusAdmin)await decision('POST',inst+'campuses/upsert',false,{...s,code:'MATRIX',name:'Matrix'});
    if(!yearEdit){
      await decision('POST',inst+'academic-years/upsert',false,{...currentYear,yearCode:'2026'});
      await decision('POST',inst+'academic-years/set-current',false,currentYear);
    }
    const audit=admin||has('access_control.manage');
    const overrides=admin&&has('functionality.override'),rbac=admin&&has('rbac.manage');
    const security='/v1/security',software='/v1/software-capabilities';
    const code='STUDENT_MANAGEMENT';
    for(const prefix of [security+'/capabilities',software]){
      const legacy=prefix!==software;
      await decision('GET',prefix,true);
      for(const path of ['/registry','/dependencies'])await decision('GET',prefix+path,company);
      const health=prefix+(legacy?'':'/capabilities')+'/:capabilityCode/dependency-health';
      await decision('GET',health.replace(':capabilityCode',code),true,undefined,health);
      const effective=legacy?'effective':'effective-capabilities';
      await decision('GET',prefix+'/me/'+effective,true);
      const scope=prefix+'/institutions/:institutionId/'+effective;
      const ownSchool=await decision('GET',scope.replace(':institutionId',s.institutionId),true,undefined,scope);
      assert.equal(ownSchool.institutionId,s.institutionId);
      if(!company){
        await request(scope.replace(':institutionId',foreign.institutionId),token,undefined,403);
        for(const path of ['/software','/institution'])
          await decision('PUT',prefix+path,false,{featureCode:code,isEnabled:true});
        await decision('PUT',prefix+'/registry',false,{capabilityCode:code,capabilityName:'Students',moduleCode:'STUDENTS',allowInstitutionOverride:true});
        await decision('PUT',prefix+'/registry/feature',false,{capabilityCode:code,permissionCode:'students.view',isActive:true});
        const dep={sourceCapabilityCode:code,dependsOnCapabilityCode:'ADMISSIONS',dependencyType:'SOFT'};
        await decision('POST',prefix+'/dependencies',false,dep);
        for(const method of ['PUT','DELETE'])await decision(method,prefix+'/dependencies/'+randomUUID(),false,dep,prefix+'/dependencies/:id');
      }
    }
    await decision('GET',software+'/effective/'+code,true,undefined,software+'/effective/:capabilityCode');
    await decision('GET',software+'/plan-mappings',company);
    if(!company)await decision('PUT',software+'/plan-mappings',false,{planCode:'MATRIX',capabilityCode:code,defaultEnabled:true});
    for(const path of [software+'/audit/institutions',software+'/audit/mutations',security+'/audit/access-control',
      security+'/audit/sensitive',security+'/audit/institutions'])await decision('GET',path,audit);
    for(const prefix of [security+'/rbac',security+'/rbac/software']){
      const allowed=rbac&&(company||!prefix.endsWith('/software'));
      await decision('GET',prefix+'/matrix',allowed);
      if(!allowed)for(const suffix of ['','/reset'])
        await decision('PUT',prefix+'/role-permission'+suffix,false,{roleCode:'PARENT',permissionCode:'students.view',isAllowed:true});
    }
    const matches=await decision('GET',security+'/users/search?q=PARENT',overrides);
    if(overrides)assert(!matches.accounts.some((a:{accountId:string})=>a.accountId===external.accountId||
      !allCampuses&&a.accountId===adjacentUser.accountId));
    for(const path of ['/users/overrides','/users/access-preview']){
      await decision('GET',security+path+'?accountId='+guardian.accountId,overrides);
      for(const target of [external,...allCampuses?[]:[adjacentUser]])
        await request(security+path+'?accountId='+target.accountId,token,undefined,403);
    }
    const override={permissionCode:'students.view',effect:'REVOKE'};
    if(!overrides)await decision('PUT',security+'/users/overrides',false,{...override,accountId:guardian.accountId});
    for(const target of [external,...allCampuses?[]:[adjacentUser]])
      await request(security+'/users/overrides',token,{...override,accountId:target.accountId},403,'PUT');
    const broadcast=canSend||has('notifications.broadcast'),report=has('notifications.reports.view')||has('notifications.manage');
    const editTemplate=has('notifications.templates.manage')||has('notifications.manage');
    const readTemplate=editTemplate||broadcast;
    const note=async(school:string,campus:string,recipient:string)=>{
      const id=randomUUID();
      await db.query(`INSERT INTO notifications(id,institution_id,campus_id,profile_id,title,message_body,status)
        VALUES($1,$2,$3,$4,'Matrix','Private','ACK_PENDING')`,[id,school,campus,recipient]);
      await db.query('INSERT INTO acknowledgements(institution_id,notification_id,profile_id) VALUES($1,$2,$3)',[school,id,recipient]);
      return id;
    };
    const localNote=await note(s.institutionId,s.campusId,profileId);
    const unrelated=await note(s.institutionId,s.campusId,guardian.activeProfile.profileId);
    const externalNote=await note(foreign.institutionId,foreign.campusId,external.activeProfile.profileId);
    const nearbyNote=await note(s.institutionId,sibling,adjacentUser.activeProfile.profileId);
    for(const basePath of ['/v1/notifications','/api/notifications','/v1/api/notifications','/api','/v1/api']){
      const pref=basePath+'/recipient_preferences',tpl=basePath+'/templates';
      const preferences=[{channelType:'EMAIL',isOptedIn:false}];
      await decision('POST',pref,true,{profileId,preferences});
      const self=await decision('GET',pref+'/'+profileId,true,undefined,pref+'/:userId');
      assert(self.rows.some((r:{profile_id:string})=>r.profile_id===profileId));
      for(const user of [external,...allCampuses?[]:[adjacentUser]]){
        await request(pref+'/'+user.activeProfile.profileId,token,undefined,403);
        await request(pref,token,{profileId:user.activeProfile.profileId,preferences},403);
      }
      const values={...s,templateCode:randomUUID(),templateName:'Matrix',bodyTemplate:'Only here',channelType:'IN_APP'};
      const created=await decision('POST',tpl,editTemplate,values);
      const templates=await decision('GET',tpl,readTemplate);
      const preview=await decision('POST',tpl+'/preview',readTemplate,{channelType:'IN_APP',templateId:localTemplate});
      if(readTemplate){
        assert.equal(preview.body,'Fixture only');
        for(const id of [externalTemplate,...allCampuses?[]:[adjacentTemplate]]){
          assert(!templates.rows.some((r:{id:string})=>r.id===id));
          await request(tpl+'/preview',token,{channelType:'IN_APP',templateId:id},400);
          await request(tpl,token,{...values,templateId:id},403);
        }
      }
      if(editTemplate)await request(tpl,token,{...values,templateId:created.templateId,templateName:'Edited'});
    }
    const thread=async(institutionId:string,campusId:string,active=true)=>{
      const id=randomUUID();
      await db.query(`INSERT INTO communication_threads(id,institution_id,campus_id,thread_type,target_scope,title)
        VALUES($1,$2,$3,'DIRECT','PROFILE','Test thread')`,[id,institutionId,campusId]);
      await db.query('INSERT INTO communication_thread_participants(thread_id,profile_id,is_active) VALUES($1,$2,$3)',[id,profileId,active]);
      await db.query('INSERT INTO communication_inbox(institution_id,profile_id,thread_id,unread_count) VALUES($1,$2,$3,1)',[institutionId,profileId,id]);
      return id;
    };
    const own=await thread(s.institutionId,s.campusId),revoked=await thread(s.institutionId,s.campusId,false);
    const elsewhere=await thread(foreign.institutionId,foreign.campusId),neighbor=await thread(s.institutionId,sibling);
    const inbox=['communication.view','communication.send','notifications.view','notifications.manage'].some(has);
    for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
      const check=async(method:string,path:string,allowed:boolean,body?:object)=>{
        const status=allowed?200:403;
        const out=await request(prefix+path,token,body,status,method);
        decisions.set(method+' '+prefix+path.split('?')[0],status);
        return out;
      };
      await check('GET','',true);
      await check('GET','/catalog',true);
      const events=prefix+'/inbox/events';
      const stream=await fetch(new URL(events,base),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
      try{
        assert.equal(stream.status,inbox?200:403,role+' '+events);
        if(inbox)assert.match(stream.headers.get('content-type')||'',/^text\/event-stream/);
        decisions.set('GET '+events,stream.status);
      }finally{await stream.body?.cancel();}
      await check('GET','/status',inbox);
      await check('GET','/reports',report);
      await check('GET','/health',broadcast||report);
      await check('POST','/queue/process',broadcast,{limit:1});
      await check('POST','/scenarios/run-now',allCampuses&&(has('notifications.manage')||has('communication.reminder.manage')),
        {dryRun:true,scenarioCodes:['LEAVE_PENDING_REMINDER']});
      const scheduled='2099-01-01T00:00:00Z';
      const message={title:'Test',messageBody:'Fixture only',channels:['IN_APP']};
      const send={...message,campusId:s.campusId,recipientProfileIds:[profileId],scheduledAt:scheduled};
      const batch={...message,campusIds:[s.campusId],profileIds:[profileId],scheduleAt:scheduled};
      await check('POST','/send',canSend,send);
      await check('POST','/broadcast',broadcast,batch);
      await request(prefix+'/send',token,{...send,campusId:foreign.campusId},403);
      await request(prefix+'/broadcast',token,{...batch,campusIds:[foreign.campusId]},403);
      await check('POST','/acknowledge',true,{notificationId:localNote});
      for(const notificationId of [unrelated,externalNote,nearbyNote])
        await request(prefix+'/acknowledge',token,{notificationId},403);
      await decision('GET',prefix+'/'+localNote+'/status',report||canSend,undefined,prefix+'/:id/status');
      if(report||canSend)for(const id of [externalNote,...allCampuses?[]:[nearbyNote]])
        await request(prefix+'/'+id+'/status',token,undefined,404);
      const policy={notificationCode:'DIRECT_MESSAGE',roleCode:'PARENT',policyMode:'INHERIT'};
      await check('PUT','/institution/policies',['CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN'].includes(role)&&has('notifications.policy.institution.manage'),policy);
      await check('PUT','/software/policies',company&&has('notifications.policy.software.manage'),policy);
      await check('GET','/preferences',true);
      const change=await check('PATCH','/preferences',true,{updates:[{notificationCode:'UNKNOWN_FIXTURE',enabled:true}]});
      assert.deepEqual(change.updated,[]);
      await check('GET','/institution/policies',['CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN'].includes(role)&&has('notifications.policy.institution.manage'));
      await check('GET','/software/policies',company&&has('notifications.policy.software.manage'));
      const reminders=inbox&&(has('notifications.manage')||has('communication.reminder.manage'));
      await check('GET','/reminder-rules',reminders);
      const rule={campusId:s.campusId,ruleCode:'FIXTURE_'+role,ruleName:'Matrix test',ruleType:'CUSTOM',
        targetProfileIds:[profileId],isEnabled:false};
      const saved=await check('PUT','/reminder-rules',reminders,rule);
      if(reminders){
        if(!allCampuses)await request(prefix+'/reminder-rules',token,{...rule,ruleId:siblingRule.ruleId},403,'PUT');
        await request(prefix+'/reminder-rules',token,{...rule,ruleId:saved.ruleId,targetProfileIds:[randomUUID()]},403,'PUT');
        await request(prefix+'/reminder-rules',token,{...rule,ruleId:saved.ruleId},200,'PUT');
      }
      await check('POST','/reminder-rules/run-now',reminders,{campusId:s.campusId});
      const sos={campusId:s.campusId,message:'Fixture alert',studentId:otherSchool};
      await request(prefix+'/sos/send',token,sos,403);
      if(!inbox||!has('communication.sos.send'))decisions.set('POST '+prefix+'/sos/send',403);
      else{
        await request(prefix+'/sos/send',token,{...sos,studentId:otherCampus},403);
        await request(prefix+'/sos/send',token,{...sos,studentId:undefined,targetProfileIds:[randomUUID()]},403);
      }
      const device={platform:'WEB',deviceToken:randomUUID()};
      assert.equal((await check('PUT','/device-token',true,device)).profileId,profileId);
      await check('POST','/device-token/remove',true,device);
      const list=await check('GET','/inbox',inbox);
      const summary=await check('GET','/inbox/summary',inbox);
      if(inbox){
        const visible=allCampuses?[own,neighbor]:[own];
        assert.equal(list.total,visible.length);
        assert.equal(summary.totalThreads,visible.length);
        assert.deepEqual(list.rows.map((r:{threadId:string})=>r.threadId).sort(),visible.sort());
      }
      await check('GET','/thread/messages?threadId='+own,inbox);
      await check('PATCH','/thread/read',inbox,{threadId:own});
      for(const threadId of [revoked,elsewhere,randomUUID(),...allCampuses?[]:[neighbor]]){
        await request(prefix+'/thread/messages?threadId='+threadId,token,undefined,403);
        await request(prefix+'/thread/read',token,{threadId},403,'PATCH');
      }
    }
    const unread=await db.query('SELECT thread_id FROM communication_inbox WHERE profile_id=$1 AND unread_count=1',[profileId]);
    assert.equal(unread.rowCount,inbox?3:4);
    for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
      const path=prefix+'/thread/send';
      const direct={title:'Fixture',body:'Test message',threadType:'DIRECT',campusId:s.campusId,
        targetProfileIds:[responder.activeProfile.profileId]};
      const compose=inbox&&(has('notifications.broadcast')||has('notifications.manage'));
      const sent=await decision('POST',path,compose,direct);
      if(compose){
        const recipients=await db.query('SELECT profile_id FROM notification_delivery_queue WHERE thread_id=$1 AND institution_id=$2',
          [sent.threadId,s.institutionId]);
        assert.deepEqual([...new Set(recipients.rows.map(r=>r.profile_id))],direct.targetProfileIds);
      }
      for(const campusId of [foreign.campusId,...allCampuses?[]:[sibling]])
        await request(path,token,{...direct,campusId},403);
      campusChecks.add('POST '+path);
    }
    if(inbox&&has('communication.sos.send')){
      for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
        const studentAlert=role!=='TEACHER';
        const alert=await request(prefix+'/sos/send',token,{campusId:s.campusId,message:'Fixture confidential details',
          studentId:studentAlert?sample:undefined,targetRoles:['PARENT'],
          targetProfileIds:studentAlert?[]:[responder.activeProfile.profileId]});
        const queued=await db.query(`SELECT profile_id,payload_json FROM notification_delivery_queue
          WHERE institution_id=$1 AND thread_id=$2`,[s.institutionId,alert.threadId]);
        assert.deepEqual(queued.rows.map((r:{profile_id:string})=>r.profile_id),
          [studentAlert?guardian.activeProfile.profileId:responder.activeProfile.profileId]);
        assert(!JSON.stringify(queued.rows).includes('confidential'));
        assert(!JSON.stringify(queued.rows).includes(sample));
        decisions.set('POST '+prefix+'/sos/send',200);
      }
    }
    for(const [path,permissions] of Object.entries(roots)){
      const expected=permissions.some(has)?200:403;
      await request(path,token,undefined,expected);
      await request(path+'?campusId='+foreign.campusId,token,undefined,403);
      if(!allCampuses)await request(path+'?campusId='+sibling,token,undefined,403);
      decisions.set('GET /v1/'+path,expected);
      campusChecks.add('GET /v1/'+path);
    }
    for(const key of adminPaths){
      const path=key.slice('POST /v1/'.length),split=path.lastIndexOf('/');
      const domain=path.slice(0,split),operation=path.slice(split+1);
      const module=domain==='store'?'procurement':domain==='store/assets'?'assets':domain;
      const leadership=module==='accreditation'||module==='governance';
      const managers=allCampuses||['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role);
      const allowed=domain==='fees/accounts'?has('fees.accounts.manage')&&!['PARENT','STUDENT'].includes(role):
        domain==='fees/books'?allCampuses&&has('fees.books.view'):
        domain==='fees/finance'?allCampuses&&has('fees.finance.view'):
        domain==='executive'?managers&&has('dashboard.executive.view'):
        has(module+'.view')&&(leadership?
        allCampuses||['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role):
        !['VENDOR','STUDENT','PARENT'].includes(role));
      const list=['schools','options','campuses'].includes(operation)||leadership&&operation==='list';
      const payload={...s,month:'2025-01',day:'2025-01-01'};
      if(!allowed||list){
        await request(path,token,payload,allowed?200:403);
        decisions.set(key,allowed?200:403);
      }
      if(!['schools','campuses','options'].includes(operation)&&!['fees/finance','executive'].includes(domain)){
        await request(path,token,{...payload,campusId:foreign.campusId},403);
        if(!allCampuses)await request(path,token,{...payload,campusId:sibling},403);
        campusChecks.add(key);
      }
    }
    const family=['PARENT','STUDENT'].includes(role);
    const studentId=family?randomUUID():undefined;
    if(family){
      await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name,student_mobile)
        VALUES($1,$2,$3,$4,'Matrix','Matrix Student',$5)`,[studentId,s.institutionId,s.campusId,'M'+role,role==='STUDENT'?mobile:null]);
      if(role==='PARENT')await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER',$2)",[studentId,mobile]);
    }
    const scopedBody={...s,yearId,studentId};
    const academic=has('academics.view')||has('academics.manage'),editAcademic=has('academics.manage');
    const classPath='/v1/academics/',attendancePath='/v1/attendance/';
    const sectionBody={...s,courseId,academicYearId:yearId,sectionId:localClass.sectionId,sectionName:'Matrix',
      effectiveFrom:'2026-06-01',assignments:[],subjectIds:[]};
    const query='?campusId='+s.campusId+'&academicYearId='+yearId+'&courseId='+courseId+'&sectionId='+localClass.sectionId;
    for(const op of ['sections','teacher-candidates','section-assignments','section-assignments/composer',
        'course-subject-mappings','course-attendance-policy-mappings','section-attendance-policy-mappings',
        'section-assignment-roles/software','section-assignment-roles/institution']){
      await decision('GET',classPath+op+query,academic&&(!op.endsWith('/software')||company));
      if(!allCampuses&&['sections','teacher-candidates','section-assignments','section-assignments/composer','section-attendance-policy-mappings'].includes(op)){
        await request(classPath+op+query.replace(s.campusId,sibling).replace(localClass.sectionId,otherClass.sectionId),token,undefined,403);
        campusChecks.add('GET '+classPath+op);
      }
      if(op==='teacher-candidates')continue;
      const softwareRole=op.endsWith('/software');
      const allowed=editAcademic&&(!softwareRole||company);
      const roles=[{softwareRoleId:randomUUID(),roleCode:'MATRIX',displayName:'Matrix',roleType:'GENERAL'}];
      if(!allowed||op==='sections')await decision('POST',classPath+op+'/upsert',allowed,{...sectionBody,roles});
      if(!allCampuses&&op.startsWith('section')&&!op.includes('roles')){
        await request(classPath+op+'/upsert',token,{...sectionBody,campusId:sibling,sectionId:otherClass.sectionId},403);
        campusChecks.add('POST '+classPath+op+'/upsert');
      }
    }
    const yearAdmin=editAcademic&&!family;
    await decision('POST',classPath+'year-setup/options',yearAdmin,s);
    if(!yearAdmin)for(const op of ['preview','confirm'])await decision('POST',classPath+'year-setup/'+op,false,
      {...s,source:yearId,target:randomUUID(),teachers:true,fees:false,confirmed:true,id:randomUUID()});
    const attend=has('attendance.view')||has('attendance.manage');
    const staffView=attend&&!family&&role!=='VENDOR';
    const classAccess=staffView&&role!=='TEACHER'&&(admin||has('attendance.manage'));
    const roster=role==='TEACHER'&&has('attendance.manage');
    await decision('GET',attendancePath+'offline-roster',roster);
    await decision('POST',attendancePath+'offline-roster',roster,{...s,profileId,versions:[]});
    await request(attendancePath+'offline-roster',token,{...s,profileId:randomUUID(),versions:[]},403);
    const attendanceOptions=await decision('GET',attendancePath+'lookups',attend);
    if(attend&&!allCampuses)assert(attendanceOptions.campuses.every((c:{id:string})=>c.id===s.campusId));
    for(const op of ['capability-status?featureCode=ATTENDANCE_TAKE','policies','policies/effective?campusCourseSectionId='+localClass.sectionId,'leaves'])
      await decision('GET',attendancePath+op,attend);
    await decision('GET',attendancePath+'compliance',staffView);
    for(const kind of ['DAILY_REGISTER','LEAVE_REPORT','STUDENT_SUMMARY']){
      const out=await decision('GET',attendancePath+'reports?reportType='+kind+'&fromDate=2026-06-01&toDate=2026-06-30',staffView);
      if(staffView&&kind==='STUDENT_SUMMARY')assert.equal(out.total,role==='TEACHER'?0:allCampuses?2:1,role);
    }
    await decision('GET',attendancePath+'sessions?campusCourseSectionId='+localClass.sectionId,classAccess);
    const entries=await decision('GET',attendancePath+'sessions/entries?sessionId='+localClass.sessionId,classAccess);
    if(classAccess)assert.equal(entries.rows.length,1);
    if(!allCampuses)await request(attendancePath+'sessions/entries?sessionId='+otherClass.sessionId,token,undefined,403);
    const wards=await decision('GET',attendancePath+'wards',true);
    assert.deepEqual(wards.rows.map((r:{studentId:string})=>r.studentId),family?[studentId]:[]);
    if(family){
      await decision('GET',attendancePath+'ward-summary?studentId='+studentId,attend);
      await request(attendancePath+'ward-summary?studentId='+sample,token,undefined,403);
    }
    const assertAction=async(path:string,body:object,allowed:boolean,scope=true)=>{
      const key='POST /v1/'+path;
      const status=allowed?200:403;
      const out=await request(path,token,body,status);
      if(scope){
        await request(path,token,{...body,campusId:foreign.campusId},403);
        if(!allCampuses)await request(path,token,{...body,campusId:sibling},403);
        campusChecks.add(key);
      }
      decisions.set(key,status);
      return out;
    };
    const chat=inbox&&has('communication.family')&&['PARENT','TEACHER'].includes(role);
    const campusList=await assertAction('family/campuses',s,chat,false);
    const conversations=await assertAction('family/rooms',s,chat);
    if(chat){
      assert.deepEqual(campusList.campuses.map((c:{id:string})=>c.id),[s.campusId]);
      assert.deepEqual(conversations.rooms,[]);
    }
    await assertAction('family/preferences',{...s,direct:true,groups:true},chat&&conversations.alertsEditable);
    for(const op of ['discussion','history','file','read','send']){
      const path='family/'+op,body={...s,room:randomUUID()};
      if(!chat)await assertAction(path,body,false);
      else await request(path,token,body,403);
    }
    const hw='/v1/homework',viewWork=has('homework.view')||has('homework.manage');
    const manageWork=!family&&has('homework.manage');
    const homeworkDraft={...s,courseId,sectionId:localClass.sectionId,academicYearId:yearId,title:'My private homeworkDraft',
      dueAt:'2026-06-05',status:'DRAFT'};
    const savedWork=await decision('POST',hw+'/upsert',manageWork,homeworkDraft);
    const workId=manageWork?savedWork.homeworkId:privateWork;
    const file={fileName:'test.pdf',fileUrl:'https://example.org/test.pdf'};
    await decision('GET',hw+'/'+workId,manageWork,undefined,hw+'/:id');
    await decision('GET',hw+'/'+workId+'/read-log',manageWork,undefined,hw+'/:id/read-log');
    await decision('POST',hw+'/'+workId+'/attachments',manageWork,file,hw+'/:id/attachments');
    if(manageWork){
      await request(hw+'/upsert',token,{...homeworkDraft,homeworkId:workId,title:'Updated homeworkDraft'});
      await request(hw+'/upsert',token,{...homeworkDraft,sectionId:otherClass.sectionId},403);
    }
    for(const id of [privateWork,...allCampuses?[]:[neighborWork]]){
      await request(hw+'/'+id,token,undefined,403);
      await request(hw+'/'+id+'/read-log',token,undefined,403);
      await request(hw+'/'+id+'/attachments',token,file,403);
      await request(hw+'/upsert',token,{...homeworkDraft,homeworkId:id},403);
    }
    const workList=await decision('GET',hw,viewWork);
    await decision('GET',hw+'/lookups',viewWork);
    const month=await decision('GET',hw+'/calendar?month=2026-06',viewWork);
    const stats=await decision('GET',hw+'/analytics?fromDate=2026-06-01&toDate=2026-06-30',viewWork);
    if(viewWork){
      const expected=[...manageWork?[workId]:[],...allCampuses?[neighborWork]:[]];
      assert.deepEqual(workList.rows.map((r:{homeworkId:string})=>r.homeworkId).sort(),expected.sort());
      assert.equal(month.totals.total,expected.length);
      assert.equal(stats.summary.totalHomework,expected.length);
      if(family)await request(hw+'?studentId='+sample,token,undefined,403);
    }
    resetFixtureBuckets();
    const vendor=role==='VENDOR',internal=!family&&!vendor;
    const purchasing=internal&&has('procurement.view'),assets=internal&&has('assets.view');
    const store=has('store.view')&&(!vendor||has('store.fulfil'));
    const stockRights:Record<string,boolean>={
      product:has('procurement.manage'),order:has('procurement.manage'),review:has('procurement.approve'),
      invoice:allCampuses&&has('procurement.invoice')&&has('fees.books.manage')&&has('fees.books.view'),
      receive:has('procurement.stock'),issue:has('procurement.stock'),damage:has('procurement.damage'),
      dispatch:has('procurement.transfer'),accept:has('procurement.transfer'),cancel:has('procurement.transfer')
    };
    for(const [op,grant] of Object.entries(stockRights))
      if(!purchasing||!grant)await assertAction('store/'+op,s,false);
    await assertAction('store/read',{...s,tab:'stock',q:'',page:0},purchasing);
    for(const op of ['read','rounds'])await assertAction('store/assets/'+op,s,assets);
    for(const op of ['register','custody','service','start','observe','finish','history','report']){
      const grant=['history','report'].includes(op)||has(['start','observe','finish'].includes(op)?'assets.verify':'assets.manage');
      if(!assets||!grant)await assertAction('store/assets/'+op,s,false);
    }
    for(const op of ['schools','options','wards','read','create','preview','allocate','handover','return','vendor']){
      const lookup=['schools','wards','options'].includes(op);
      const allowed=store&&(lookup||op==='read'||(op==='handover'?vendor||internal&&has('store.distribute'):
        internal&&has(op==='vendor'?'store.vendors':op==='return'?'store.returns':'store.manage')));
      if(!allowed||lookup||op==='read'){
        const path='store/distribution/'+op;
        const out=await assertAction(path,scopedBody,allowed,!lookup);
        if(allowed&&family&&op==='wards')assert.deepEqual(out.wards.map((w:{studentId:string})=>w.studentId),[studentId]);
        if(allowed&&family&&(op==='options'||op==='read'))for(const id of [sample,otherSchool,otherCampus])
          await request(path,token,{...scopedBody,studentId:id},403);
      }
    }
    resetFixtureBuckets();
    const linked=await assertAction('enrollment/wards',{institutionId:s.institutionId},family,false);
    if(family)assert.deepEqual(linked.wards.map((r:{studentId:string})=>r.studentId),[studentId]);
    const manageIntake=!family&&has('admissions.manage'),approveIntake=!family&&has('admissions.approve');
    const intake=role!=='STUDENT'&&(manageIntake||approveIntake||has('admissions.view'));
    for(const key of protectedPaths.filter(k=>k.startsWith('POST /v1/enrollment/'))){
      const op=key.split('/').pop()!;
      if(op==='wards')continue;
      const lookup=['schools','options','list'].includes(op);
      const life=['history','move','exit','issue','roster','previewYear','commitYear','yearHistory'].includes(op)||op.startsWith('document');
      if(op==='history')resetFixtureBuckets();
      const promote=!family&&has('students.promote'),issue=!family&&has('certificates.manage');
      const allowed=life?(op==='history'?promote||issue:op==='issue'||op.startsWith('document')?issue:promote):
        intake&&(lookup||(['approve','reject','exempt','offer'].includes(op)?approveIntake:
          op==='merit'?manageIntake||approveIntake:op==='details'?manageIntake||approveIntake||role==='PARENT':
          manageIntake||role==='PARENT'&&['enquire','apply'].includes(op)));
      const body={...s,mode:life?'lifecycle':'admissions',id:sample,version:1};
      if(!allowed||lookup||op==='history')await assertAction('enrollment/'+op,body,allowed,!['schools','options'].includes(op));
      if(op==='history'&&allowed){
        for(const id of [otherCampus,otherSchool])await request('enrollment/history',token,{...body,id},403);
      }
    }
    const feePlan=!family&&has('fees.plan.manage'),credit=!family&&has('fees.credit.manage');
    const feeRead=has('fees.view')||!family&&['manage','plan.manage','collect','credit.manage','discount.request',
      'discount.review','cancel','refund.approve','refund','reconcile','report.view'].some(code=>has('fees.'+code));
    const payer=role==='PARENT'&&has('fees.pay'),specialManager=feePlan&&has('circular.manage');
    const specialParent=role==='PARENT'&&has('circular.view')&&has('fees.view');
    const feeActions:Record<string,boolean>={
      schools:true,options:true,wards:true,list:true,students:feePlan||credit,plan:feePlan,issue:feePlan,
      collect:!family&&has('fees.collect'),request:role!=='STUDENT'&&has('fees.discount.request'),
      review:!family&&has('fees.discount.review'),refund:!family&&has('fees.refund'),reconcile:!family&&has('fees.reconcile'),
      checkout:payer,check:payer||!family&&has('fees.reconcile'),report:!family&&has('fees.report.view'),
      export:!family&&has('fees.report.view')&&has('fees.report.export'),bulkOptions:feePlan,bulkPreview:feePlan,bulkIssue:feePlan,
      family:payer,familyCheckout:payer,advance:credit,credit:family||credit,applyCredit:credit,cancel:!family&&has('fees.cancel'),
      refundReview:!family&&has('fees.refund.approve'),special:specialManager||specialParent,publishSpecial:specialManager,
      participants:specialManager,consent:specialParent,decline:specialParent,registrationStatus:specialParent
    };
    for(const [op,grant] of Object.entries(feeActions)){
      const allowed=feeRead&&grant;
      const lookup=['schools','options','wards'].includes(op);
      if(allowed&&!lookup&&!['list','students','bulkOptions','family'].includes(op))continue;
      const out=await assertAction('fees/'+op,scopedBody,allowed,!lookup);
      if(allowed&&family&&op==='wards')assert.deepEqual(out.wards.map((w:{studentId:string})=>w.studentId),[studentId]);
      if(allowed&&family&&op==='list')for(const id of [sample,otherSchool,otherCampus])
        await request('fees/list',token,{...scopedBody,studentId:id},403);
    }
    for(const op of ['schools','options','load','mark','save','prepare','publish','cancel']){
      const mode=op==='save'?'salary':['prepare','publish','cancel'].includes(op)?'run':'attendance';
      const allowed=!family&&(mode==='salary'?has('payroll.settings.manage'):mode==='run'?
        has('payroll.process')||has('payroll.publish'):has('staff.attendance.manage'));
      if(!allowed||['schools','options','load'].includes(op))
        await assertAction('payroll/'+op,{...s,mode,date:'2025-01-01'},allowed,!['schools','options'].includes(op));
    }
    const crew=['DRIVER','ATTENDANT'].includes(role);
    const transportManager=!crew&&!family&&has('transport.manage');
    const leader=allCampuses||['CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role);
    const directory=has('students.view')||has('students.manage');
    const editStudent=!family&&role!=='TEACHER'&&has('students.manage');
    const options=await request('students/lookups',token,undefined,directory?200:403);
    const register=await request('students/list?pageSize=100',token,undefined,directory?200:403);
    if(directory){
      const ids=register.rows.map((r:{studentId:string})=>r.studentId);
      assert(!ids.includes(otherSchool));
      assert.equal(ids.includes(otherCampus),allCampuses,role);
      assert.equal(ids.includes(sample),!family&&role!=='TEACHER',role);
      if(family)assert.deepEqual(ids,[studentId]);
      if(!allCampuses)assert(options.campuses.every((c:{id:string})=>c.id===s.campusId));
    }
    decisions.set('GET /v1/students/lookups',directory?200:403);
    decisions.set('GET /v1/students/list',directory?200:403);
    const sensitive=directory&&allCampuses;
    await request('students/sensitive?studentId='+sample+'&reason=FixtureReview',token,undefined,sensitive?200:403);
    decisions.set('GET /v1/students/sensitive',sensitive?200:403);
    for(const id of [sample,otherSchool,...allCampuses?[]:[otherCampus]]){
      const body={...s,studentId:id};
      const expected=!editStudent?403:id===sample?200:404;
      if(id!==sample||!editStudent)
        await request('students/upsert',token,{payload:{...body,identity:{firstName:'Changed'}}},expected);
      for(const action of ['archive','restore']){
        await request('students/'+action,token,body,expected,'PATCH');
        if(id===sample)decisions.set('PATCH /v1/students/'+action,expected);
      }
    }
    if(!editStudent)decisions.set('POST /v1/students/upsert',403);
    const hr=has('hr.view')||has('hr.manage'),hrManage=has('hr.manage');
    const staffBase='/v1/hr-staff/';
    await decision('GET',staffBase+'capability-status?featureCode=STAFF_MANAGEMENT',true);
    await decision('GET',staffBase+'leave/requests',hr);
    await decision('GET',staffBase+'tasks',true);
    const personalTask=internal&&role!=='ALUMNI_USER';
    const task={institutionId:s.institutionId,taskType:'MY_PROFILE_COMPLETION',action:'DONE',accountId:responder.accountId};
    await decision('POST',staffBase+'tasks/state',personalTask,task);
    const state=await db.query(`SELECT account_id FROM user_task_states WHERE institution_id=$1 AND task_type=$2 AND is_done`,
      [s.institutionId,task.taskType]);
    assert.deepEqual(state.rows.map(r=>r.account_id),personalTask?[ctx.accountId]:[]);
    if(personalTask)await request(staffBase+'tasks/state',token,{...task,action:'RESET'});
    await request(staffBase+'tasks/state',token,{...task,taskType:'MY_UNRECOGNIZED'},403);
    await decision('POST',staffBase+'validation-rules/upsert',hrManage,{requireDob:true});
    if(!hrManage)await decision('POST',staffBase+'staff/workflow/request/review',false,
      {requestId:randomUUID(),requestType:'QUALIFICATION',decision:'APPROVE'});
    await decision('GET',staffBase+'leave/policies',hr);
    await decision('GET',staffBase+'validation-rules',hr);
    await decision('GET',staffBase+'staff/workflow/requests',hrManage);
    await decision('POST',staffBase+'leave/policies/upsert',hrManage,{leaveType:'MATRIX',annualQuotaDays:10});
    for(const kind of ['qualification','experience','attendance','leave']){
      const path=staffBase+'staff/workflow/'+kind;
      const body={staffId:employee,qualificationName:'Degree',employerName:'Matrix',leaveType:'MATRIX',balanceDays:2};
      await decision('POST',path+'/upsert',hrManage,body);
      if(hrManage)for(const id of [foreignEmployee,...allCampuses?[]:[outsideEmployee]])
        await request(path+'/upsert',token,{...body,staffId:id},404);
      if(kind==='qualification'||kind==='experience'){
        const table=kind==='qualification'?'staff_qualifications':'staff_experience_history';
        const id=hrManage?(await db.query('SELECT id FROM '+table+' WHERE staff_id=$1 AND is_active',[employee])).rows[0].id:randomUUID();
        await decision('PATCH',path+'/deactivate',hrManage,{...body,id});
        if(hrManage)await request(path+'/upsert',token,{...body,id},404);
      }
    }
    const staffList=await request('hr-staff/staff',token,undefined,hr?200:403);
    const staffLookups=await request('hr-staff/lookups',token,undefined,hr?200:403);
    if(hr){
      const ids=staffList.rows.map((r:{id:string})=>r.id);
      assert(ids.includes(employee)&&!ids.includes(foreignEmployee));
      assert.equal(ids.includes(outsideEmployee),allCampuses);
      assert.equal(ids.includes(unassigned),allCampuses);
      if(!allCampuses)assert(staffLookups.campuses.every((c:{id:string})=>c.id===s.campusId));
    }
    for(const op of ['staff','lookups'])decisions.set('GET /v1/hr-staff/'+op,hr?200:403);
    for(const staffId of [employee,foreignEmployee,...allCampuses?[]:[outsideEmployee,unassigned]]){
      const scope=staffId===employee?200:404;
      for(const op of ['sensitive','workflow']){
        const status=(op==='workflow'?hr:hrManage)?scope:403;
        await request('hr-staff/staff/'+op+'?staffId='+staffId+'&reason=FixtureReview',token,undefined,status);
        if(staffId===employee)decisions.set('GET /v1/hr-staff/staff/'+op,status);
      }
      for(const op of ['status','archive','restore']){
        const status=hrManage?scope:403;
        await request('hr-staff/staff/'+op,token,{institutionId:s.institutionId,staffId,isActive:false},status,'PATCH');
        if(staffId===employee)decisions.set('PATCH /v1/hr-staff/staff/'+op,status);
      }
    }
    const grantsByModule:Record<string,boolean>={
      library:has('library.view'),transport:transportManager||has('transport.view'),
      timetable:has('timetable.view'),exams:has('exams.view'),
      lms:has('lms.view'),planning:has('planning.view'),support:has('support.ticket.view'),
      'school-health':has('health.view')&&['HEALTH_ADMIN','HEALTH_OFFICER','SUPER_ADMIN','PARENT'].includes(role),
      hostel:has('hostel.view'),visitor:has('visitor.view')&&!['STUDENT','VENDOR'].includes(role),
      alumni:has('alumni.view')&&role!=='PARENT',
      surveys:has('surveys.view')&&(family||leader&&has('surveys.manage')),
      giving:has('giving.view')&&((['STUDENT','ALUMNI_USER'].includes(role)&&has('alumni.view'))||
        has('giving.manage')&&(allCampuses||['CAMPUS_ADMIN','PRINCIPAL','ALUMNI_COORDINATOR'].includes(role)))
    };
    // Only lookups and expected denials here. Keep stateful workflows sequential.
    for(let start=0;start<familyPaths.length;start+=4)await Promise.all(familyPaths.slice(start,start+4).map(async key=>{
      const path=key.slice('POST /v1/'.length),[domain,op]=path.split('/');
      let allowed=grantsByModule[domain];
      const lookup=['schools','wards','options'].includes(op);
      const body={...s,studentId,manage:false,mode:'view',yearId:randomUUID()};
      const learning=domain==='lms'||domain==='planning';
      if(learning&&!lookup){
        body.yearId=yearId;
        if(allowed&&!['supportBoard','supportCase','coordinate','balance'].includes(op)){
          const outside={...body,section:otherClass.sectionId,subject:randomUUID()};
          await request(path,token,family?{...outside,studentId:sample}:outside,403);
        }
        if(domain==='lms'){
          if(['reflect','submit','complete','practise'].includes(op))allowed&&=role==='STUDENT'&&has('lms.attempt');
          if(op==='tutor')allowed&&=role==='STUDENT'&&has('lms.ai_tutor.use');
          if(op==='material')allowed&&=!family&&has('lms.content.manage');
          if(['question','test'].includes(op))allowed&&=!family&&has('lms.quiz.manage');
          if(['pending','review','skill','assess'].includes(op))allowed&&=!family&&has('lms.life_skills.manage');
          if(['entry','shareEntry','archiveEntry'].includes(op))allowed&&=!family&&has('lms.portfolio.manage')&&has('lms.portfolio.view');
          if(op==='portfolio')allowed&&=has('lms.portfolio.view');
        }else if(['acknowledge','practiceDone','parentFeedback'].includes(op))allowed&&=role==='PARENT';
        else if(!['list','interventions','supportBoard','supportCase','coordinate','balance'].includes(op))
          allowed&&=!family&&(role==='TEACHER'?has('planning.teach')&&!['publish','unit','remove'].includes(op):has('planning.manage'));
      }
      if(domain==='library'&&!lookup&&!['list','open'].includes(op)){
        const personal=['reserve','cancel','renew'].includes(op)&&['TEACHER','STUDENT'].includes(role)||
          ['progress','current'].includes(op)&&role==='STUDENT';
        body.manage=!personal;
        if(body.manage)allowed=!family&&has('library.manage');
      }
      if(domain==='timetable'&&['save','publish'].includes(op)){
        body.manage=true;
        allowed=has('timetable.manage');
      }
      if(domain==='exams'&&!lookup&&!['list','detail','export'].includes(op)){
        const entry=['draft','submit','request'].includes(op);
        body.mode=entry?'entry':'manage';
        allowed=!family&&has(entry?'exams.marks.entry':'exams.manage');
      }
      if(domain==='transport'&&!lookup&&op!=='list'){
        const operate=crew&&has('transport.operate');
        if(op==='journeys')allowed=allowed&&family;
        else if(['sharing','position'].includes(op))allowed=allowed&&operate;
        else if(!transportManager)allowed=allowed&&operate&&['roster','start','mark','finish','delay','arrive'].includes(op);
      }
      if(!allowed||lookup||learning&&op==='list'){
        const data=await request(path,token,body,allowed?200:403);
        if(allowed&&learning&&op==='list'){
          assert(!data.sections.some((section:{id:string})=>section.id===otherClass.sectionId));
          if(family||role==='TEACHER')assert.equal(data.sections.length,0);
        }
        if(allowed&&op==='wards')assert.deepEqual(data.wards.map((w:{studentId:string})=>w.studentId),family?[studentId]:[]);
        if(allowed&&family&&op==='options'&&['hostel','school-health','visitor','lms','planning','exams'].includes(domain))
          await request(path,token,{...body,studentId:randomUUID()},403);
        if(allowed&&op==='options'&&!allCampuses)
          assert(data.campuses.every((c:{id:string})=>c.id===s.campusId),key+' '+role);
        decisions.set(key,allowed?200:403);
      }
      if(!lookup){
        await request(path,token,{...body,campusId:foreign.campusId},403);
        if(!allCampuses)await request(path,token,{...body,campusId:sibling},403);
        campusChecks.add(key);
      }
    }));
    const manage=has('noticeboard.manage'),view=manage||has('noticeboard.view');
    const noticeId=await makeNotice(s.campusId);
    const board={...boardDraft,noticeId,targetRoles:[role]};
    const boardFile={...s,fileName:'Fixture.pdf',fileUrl:'https://example.invalid/fixture.pdf'};
    for(const path of ['notices','notices/lookups']){
      await request(path,token,undefined,view?200:403);
      decisions.set('GET /v1/'+path,view?200:403);
    }
    await request('notices/upsert',token,board,manage?200:403);
    await request('notices/'+noticeId+'/attachments',token,boardFile,manage?200:403);
    await request('notices/publish',token,board,manage?200:403);
    if(!manage)await request('notices/publish',boardOwner,board);
    await request('notices/'+noticeId,token,undefined,view?200:403);
    const revision=(await db.query('SELECT notice_revision FROM circulars WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
      [s.institutionId,s.campusId,noticeId])).rows[0].notice_revision;
    await request('notices/receipt',token,{...board,revision,action:'read'},view?200:403);
    await request('notices/archive',token,board,manage?200:403);
    for(const path of ['upsert','publish','archive',':id/attachments'])decisions.set('POST /v1/notices/'+path,manage?200:403);
    decisions.set('GET /v1/notices/:id',view?200:403);
    decisions.set('POST /v1/notices/receipt',view?200:403);
    for(const id of allCampuses?[foreignNotice]:[foreignNotice,siblingNotice]){
      await request('notices/'+id,token,undefined,view?404:403);
      for(const op of ['publish','archive','upsert'])
        await request('notices/'+op,token,{...board,noticeId:id,title:'Changed'},manage?404:403);
      await request('notices/'+id+'/attachments',token,boardFile,manage?404:403);
    }
    const manager=has('circular.manage'),reader=manager||has('circular.view');
    const circularRead=reader?200:403,circularWrite=manager?200:403;
    const feed=await request('circulars?status=DRAFT',token,undefined,circularRead);
    if(reader){
      assert(!feed.rows.some((row:{circularId:string})=>row.circularId===noticeId));
      if(!manager)assert(!feed.rows.some((row:{circularId:string})=>[hidden,unpublished].includes(row.circularId)));
    }
    await request('circulars/lookups',token,undefined,circularRead);
    await request('circulars/'+announcement,token,undefined,circularRead);
    await request('circulars/compliance/list',token,undefined,circularWrite);
    await request('circulars/'+announcement+'/responses',token,undefined,circularWrite);
    await request('circulars/acknowledge',token,{...s,circularId:announcement},circularRead);
    const response={...s,studentId,circularId:pollId,responseMode:'SINGLE_SELECT'};
    await request('circulars/response',token,{...response,selectedOptionId:unrelatedOption},reader?400:403);
    await request('circulars/response',token,{...response,selectedOptionId:validOption},circularRead);
    const draft=await request('circulars/upsert',token,boardDraft,circularWrite);
    if(manager){
      const empty={...boardDraft,circularId:draft.circularId,targetRoles:['MATRIX_UNASSIGNED']};
      await request('circulars/upsert',token,empty);
      const published=await request('circulars/publish',token,empty);
      assert.equal(published.notification,'No matching recipients');
      const reminder=await request('circulars/remind',token,{...empty,targetProfileIds:[ctx.activeProfile.profileId]});
      assert.equal(reminder.remindedCount,0);
      assert.equal((await db.query("SELECT FROM communication_threads WHERE institution_id=$1 AND thread_type='CIRCULAR'",[s.institutionId])).rowCount,0);
    }
    for(const id of [noticeId,...allCampuses?[]:[adjacent],...manager?[]:[hidden,unpublished]]){
      await request('circulars/'+id,token,undefined,reader?404:403);
      await request('circulars/acknowledge',token,{...s,circularId:id},reader?404:403);
      await request('circulars/publish',token,{...s,circularId:id},manager?404:403);
      await request('circulars/remind',token,{...s,circularId:id},manager?404:403);
    }
    for(const path of ['GET /v1/circulars','GET /v1/circulars/lookups','GET /v1/circulars/:id',
      'POST /v1/circulars/acknowledge','POST /v1/circulars/response'])decisions.set(path,circularRead);
    for(const path of ['GET /v1/circulars/compliance/list','GET /v1/circulars/:id/responses','POST /v1/circulars/upsert'])
      decisions.set(path,circularWrite);
    for(const path of ['publish','remind'])decisions.set('POST /v1/circulars/'+path,circularWrite);
    for(const key of protectedPaths)if(!decisions.has(key)){
      const route=key.slice(key.indexOf('/')).replace(/^\/(?:v1\/)?(?:api\/)?/,'');
      const domain=route.split('/')[0]||'root';
      missingByModule.set(domain,(missingByModule.get(domain)??0)+1);
    }
    verified+=decisions.size;
    scopeChecks+=campusChecks.size;
    for(const key of decisions.keys())assert(protectedPaths.includes(key),key);
    if(process.env.ENDPOINT_REPORT==='1')for(const key of protectedPaths)
      console.log('MATRIX',role,key,'role='+ (decisions.get(key)??'untested'),
        'campus='+(campusChecks.has(key)?'denied-outside-scope':'untested'),'school=gateway');
    if(role==='CAMPUS_ADMIN'){
      const current=await fixtureProfile(s,'TEACHER','9188888821');
      const outside=await fixtureProfile({...s,campusId:sibling},'TEACHER','9188888822');
      const pending=async(account:string)=>(await db.query(`INSERT INTO auth_password_reset_approval_requests
        (institution_id,account_id,mobile) SELECT $1,id,mobile FROM auth_accounts WHERE id=$2 RETURNING id`,
        [s.institutionId,account])).rows[0].id;
      const localId=await pending(current.accountId),outsideId=await pending(outside.accountId);
      const approvals=await request('auth/password/reset/approvals?status=PENDING&token='+token,token);
      assert.deepEqual(approvals.requests.map((r:{requestId:string})=>r.requestId),[localId]);
      const review='auth/password/reset/approval/review';
      await request(review,token,{requestId:outsideId,decision:'APPROVE'},403);
      await request(review,token,{requestId:localId,decision:'APPROVE'});
      await request(review,token,{requestId:localId,decision:'APPROVE'},403);
      assert.equal((await db.query('SELECT account_id FROM auth_password_reset_tokens WHERE account_id=ANY($1::uuid[])',
        [[current.accountId,outside.accountId]])).rowCount,1);
      await request('auth/users/upsert',token,{institutionId:s.institutionId,mobile:'9188888822',accountId:outside.accountId,
        roleCodes:['TEACHER'],campusIds:[s.campusId],isActive:false},403);
      assert.equal((await db.query('SELECT is_active FROM auth_accounts WHERE id=$1',[outside.accountId])).rows[0].is_active,true);
      const directory=await request('auth/users?token='+token+'&pageSize=100',token);
      assert(!JSON.stringify(directory).includes(outside.accountId));
      assert(JSON.stringify(directory).includes(current.accountId));
      const list=await request('auth/users/campuses?token='+token,token);
      assert.deepEqual(list.campuses.map((c:{campusId:string})=>c.campusId),[s.campusId]);
      await request('auth/users/upsert',token,{institutionId:s.institutionId,mobile:'9188888811',
        roleCodes:['TEACHER'],campusIds:[sibling]},403);
    }
    if(!company){
      assert.equal((await resolveProfileAccess({targetInstitutionId:foreign.institutionId},ctx)).ok,false,role);
      assert.equal((await resolveProfileAccess({targetCampusId:foreign.campusId},ctx)).ok,false,role);
    }
    profiles.push(ctx);
  }
  for(const [id,institution,campus] of [[otherSchool,foreign.institutionId,foreign.campusId],[otherCampus,s.institutionId,sibling]]){
    assert.equal((await db.query(`SELECT id FROM students WHERE institution_id=$1 AND campus_id=$2 AND id=$3
      AND full_name='Matrix Test' AND NOT soft_deleted AND is_active`,[institution,campus,id])).rowCount,1);
  }
  for(const [id,institution,campus] of [[foreignNotice,foreign.institutionId,foreign.campusId],[siblingNotice,s.institutionId,sibling]]){
    const unchanged=await db.query(`SELECT title,status FROM circulars c WHERE institution_id=$1 AND campus_id=$2 AND id=$3
      AND NOT EXISTS(SELECT FROM circular_attachments WHERE circular_id=c.id)`,[institution,campus,id]);
    assert.deepEqual(unchanged.rows,[{title:boardDraft.title,status:'DRAFT'}]);
  }
  console.log('Unverified by module:',JSON.stringify(Object.fromEntries([...missingByModule].sort((a,b)=>b[1]-a[1]))));
  console.log('Handler role decisions:',verified,'campus denial cases:',scopeChecks,
    'protected role pairs without matrix decision:',protectedPaths.length*profiles.length-verified);
  const teacher=profiles.find(p=>p.activeProfile.roleCode==='TEACHER')!;
  const teacherId=teacher.activeProfile.profileId;
  await db.query('INSERT INTO auth_profile_campuses(profile_id,campus_id,is_active) VALUES($1,$2,false)',[teacherId,s.campusId]);
  assert.equal((await resolveProfileAccess({},teacher)).ok,false);
  await db.query('UPDATE auth_profile_campuses SET is_active=true WHERE profile_id=$1',[teacherId]);
  await db.query('UPDATE campuses SET is_active=false WHERE id=$1 AND institution_id=$2',[s.campusId,s.institutionId]);
  assert.equal((await resolveProfileAccess({},teacher)).ok,false);
  await db.query('UPDATE campuses SET is_active=true WHERE id=$1 AND institution_id=$2',[s.campusId,s.institutionId]);
  async function verify(scope:string){
    for(const ctx of profiles){
      const result=await resolveProfileAccess({},ctx);
      assert(result.ok);
      for(const {feature_code:code,permission_code:permission,allow_institution_override:override} of bindings){
        if(scope==='INSTITUTION'&&override===false)continue;
        assert(result.access.disabledFeatures.has(code),scope+' '+ctx.activeProfile.roleCode+' enabled '+code);
        if(permission&&!sharedBinding(code,permission))
          assert(!result.access.permissions.includes(permission),scope+' '+ctx.activeProfile.roleCode+' retained '+permission);
      }
    }
  }
  for(const [scope,id] of [['CAMPUS',s.campusId],['INSTITUTION',s.institutionId]]){
    await db.query(`INSERT INTO feature_flags(feature_code,scope_type,scope_ref_id,is_enabled)
      SELECT feature_code,$1,$2,false FROM product_capabilities WHERE is_active`,[scope,id]);
    try{await verify(scope);}
    finally{await db.query('DELETE FROM feature_flags WHERE scope_type=$1 AND scope_ref_id=$2',[scope,id]);}
  }
  // Only in the disposable release fixture verified above. Restore before other suites run.
  const enabled=await db.query("UPDATE feature_flags SET is_enabled=false WHERE scope_type='PRODUCT' AND is_enabled RETURNING id");
  try{await verify('PRODUCT');}
  finally{await db.query("UPDATE feature_flags SET is_enabled=true WHERE id=ANY($1::uuid[])",[enabled.rows.map(r=>r.id)]);}
  console.log('Policy matrix passed:',profiles.length,'roles x',codes.size,'capabilities across product, school and campus');
  if(process.env.REQUIRE_HANDLER_MATRIX==='1')
    assert.equal(verified,protectedPaths.length*profiles.length,'Incomplete protected handler role matrix');
}
try {
  await request('ready');
  const a=await school('E2E_A'),b=await school('E2E_B');
  const owner=await login(a,'SUPER_ADMIN','9000000011');
  const other=await login(b,'SUPER_ADMIN','9000000012');
  const parent=await login(a,'PARENT','9000000013');
  const newUser={institutionId:a.institutionId,mobile:'9188888819',roleCodes:['TEACHER'],campusIds:[a.campusId]};
  await request('auth/users/upsert',owner,newUser,400);
  const created=await request('auth/users/upsert',owner,{...newUser,defaultPassword:randomUUID()});
  await request('auth/users/upsert',owner,{...newUser,accountId:created.accountId,displayName:'Teacher'});
  await request('auth/users/upsert',owner,{institutionId:a.institutionId,mobile:'9000000012',
    roleCodes:['TEACHER'],campusIds:[a.campusId],isActive:false},403);
  const administrative=endpoints(app).filter(key=>/^POST \/v1\/(?:governance|accreditation|store(?:\/assets)?|facilities)\/\w+$/.test(key));
  assert(administrative.length>=53);
  for(const key of administrative){
    const path=key.slice('POST /v1/'.length);
    await request(path,parent,a,403);
    await request(path,other,a,403);
    if(!/\/(schools|campuses|options)$/.test(path))await request(path,owner,{...a,campusId:b.campusId},403);
    if(process.env.ENDPOINT_REPORT==='1')console.log('Administrative denial checks passed:',key);
  }
  console.log('Administrative endpoints checked:',administrative.length);
  const draft={...a,title:'School A announcement',contentText:'Private to A',targetRoles:['PARENT'],requiresAcknowledgement:true};
  const {noticeId}=await request('notices/upsert',owner,draft);
  assert.ok(noticeId);
  const detail='notices/'+noticeId;
  await request(detail,parent,undefined,404);
  await request('notices/upsert',parent,draft,403);
  await request('notices/publish',owner,{institutionId:a.institutionId,noticeId});
  assert.equal((await request(detail,parent)).row.title,draft.title);
  assert.equal((await request('notices',parent)).total,1);
  const notice=(await request('notices',parent)).rows[0];
  assert.equal(notice.engagement,null);
  assert.equal(notice.requiresAcknowledgement,true);
  const read={noticeId,revision:notice.revision,institutionId:a.institutionId,action:'read'};
  const ack={...read,action:'acknowledge'};
  await request('notices/receipt',other,ack,403);
  await request('notices/receipt',owner,ack,404);
  const first=await request('notices/receipt',parent,read);
  assert.equal(first.receipt.acknowledgedAt,null);
  const confirmed=await request('notices/receipt',parent,ack);
  assert.ok(confirmed.receipt.acknowledgedAt);
  assert.equal(first.receipt.readAt,confirmed.receipt.readAt);
  assert.deepEqual(await request('notices/receipt',parent,ack),confirmed);
  assert.deepEqual((await request('notices',owner)).rows[0].engagement,{reads:1,acknowledged:1});
  const edited={...draft,noticeId,title:'Changed announcement',status:'PUBLISHED'};
  await request('notices/upsert',owner,edited);
  await request('notices/receipt',parent,ack,404);
  const current=(await request('notices',parent)).rows[0];
  assert.equal(current.acknowledgedAt,null);
  const {activeProfile}=await request('auth/me/bootstrap',parent);
  const student=randomUUID();
  await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
    VALUES($1,$2,$3,'OFFLINE1','Example','Example Student')`,[student,a.institutionId,a.campusId]);
  await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER','9000000013')",[student]);
  const download='sync-telemetry/download';
  const selection={...a,role:'PARENT',profileId:activeProfile.profileId,ward:student,attendance:[],workspace:[],calendar:[]};
  const result=await request(download,parent,selection);
  const details=result.feeds.attendance.changed[0];
  assert.equal(details.title,'Example Student');
  assert(!JSON.stringify(result).includes('9000000013'));
  const same=await request(download,parent,{...selection,attendance:[{id:details.id,revision:details.revision}]});
  assert.deepEqual(same.feeds.attendance,{order:['student'],changed:[]});
  await request(download,parent,{...selection,role:'DRIVER'},403);
  await request(download,parent,{...selection,...b},403);
  await request(download,parent,{...selection,ward:randomUUID()},403);
  const workflows='sync-telemetry/workflows';
  const support={institutionId:a.institutionId,profileId:activeProfile.profileId,role:'PARENT',requestId:randomUUID(),
    items:[{op:'ticket',requestId:randomUUID(),campusId:a.campusId,studentId:student,recorded:Date.now(),
      title:'Bus question',message:'Confirm route',priority:'Normal',department:'Transport'}]};
  await request(workflows,parent,support);
  await request(workflows,parent,support);
  assert.equal((await db.query('SELECT id FROM support_cases WHERE institution_id=$1 AND campus_id=$2 AND student=$3',
    [a.institutionId,a.campusId,student])).rowCount,1);
  const mine={...a,studentId:student};
  const [ownTicket]=(await request('support/list',parent,mine)).tickets;
  assert.equal((await request('support/detail',parent,{...mine,id:ownTicket.id})).ticket.title,'Bus question');
  const peer=await login(a,'PARENT','9000000018');
  const peerStudent=randomUUID(),siblingCampus=randomUUID(),siblingStudent=randomUUID();
  await db.query("INSERT INTO campuses(id,institution_id,code,name) VALUES($1,$2,'OTHER','Other')",[siblingCampus,a.institutionId]);
  for(const [id,campus,mobile] of [[peerStudent,a.campusId,'9000000018'],[siblingStudent,siblingCampus,'9000000013']]){
    await db.query(`INSERT INTO students(id,institution_id,campus_id,student_unique_id,first_name,full_name)
      VALUES($1,$2,$3,$4,'Fixture','Fixture Student')`,[id,a.institutionId,campus,randomUUID().slice(0,10)]);
    await db.query("INSERT INTO student_parents(student_id,parent_type,mobile_number) VALUES($1,'MOTHER',$2)",[id,mobile]);
  }
  assert.deepEqual((await request('support/options',parent,{...a,studentId:siblingStudent})).campuses,[]);
  assert.deepEqual((await request('support/list',peer,{...a,studentId:peerStudent})).tickets,[]);
  for(const op of ['detail','reply','escalate','rate','resolve','claim','route','reopen']){
    const payload={...mine,id:ownTicket.id,revision:ownTicket.revision,message:'Fixture reply',rating:5,department:'General'};
    await request('support/'+op,peer,{...payload,studentId:peerStudent},403);
    await request('support/'+op,peer,payload,403);
    await request('support/'+op,other,{...payload,...b},403);
  }
  assert.equal((await request('support/detail',parent,{...mine,id:ownTicket.id})).ticket.revision,ownTicket.revision);
  await request(workflows,parent,{...support,items:[{...support.items[0],requestId:randomUUID(),studentId:randomUUID()}]},409);
  await db.query("DELETE FROM student_parents WHERE student_id=$1",[student]);
  await request('support/detail',parent,{...mine,id:ownTicket.id},403);
  await request(workflows,parent,{...support,items:[{...support.items[0],requestId:randomUUID()}]},409);
  await request(download,parent,selection,403);
  console.log('Offline student projection, revisions, role, school and revoked family link passed');
  const batch={...a,profileId:activeProfile.profileId,role:'PARENT',requestId:randomUUID(),
    items:[{op:'notice',action:'acknowledge',noticeId,revision:current.revision,campusId:a.campusId,
      requestId:randomUUID(),recorded:Date.now()}]};
  const {campusId,...offline}=batch;
  const repair={op:'repair',campusId,title:'Light fixture',location:'Room 105',priority:'Normal',
    details:'Light not working',requestId:randomUUID(),recorded:Date.now()};
  await request('sync-telemetry/workflows',parent,{...offline,items:[repair]},403);
  const admin=(await request('auth/me/bootstrap',owner)).activeProfile;
  const work={...offline,profileId:admin.profileId,role:admin.roleCode,items:[repair]};
  const round=randomUUID();
  await db.query('INSERT INTO asset_rounds(institution_id,campus_id,id,label,opened_by,inventory) VALUES($1,$2,$3,$4,$5,false)',
    [a.institutionId,campusId,round,'Verification',admin.profileId]);
  await db.query(`INSERT INTO asset_checks(institution_id,campus_id,round_id,kind,code,name,expected)
    VALUES($1,$2,$3,'Asset','ABC','Desk',1)`,[a.institutionId,campusId,round]);
  const observation={op:'observe',recorded:Date.now(),campusId,requestId:randomUUID(),
    entry:{id:round,kind:'Asset',code:'ABC',condition:'Found',actual:1,note:''}};
  const requirement={op:'compliance',recorded:Date.now(),campusId,requestId:randomUUID(),kind:'Inspection',
    title:'Campus inspection',owner:admin.profileId,authority:'Board',due:'2028-04-01',notes:'Prepare'};
  const submissions={...work,items:[observation,requirement]};
  await request(workflows,owner,submissions);
  await request(workflows,owner,submissions);
  const {rows:records}=await db.query('SELECT id,revision FROM governance_items WHERE institution_id=$1 AND campus_id=$2',
    [a.institutionId,campusId]);
  assert.equal(records.length,1);
  const amend={op:'amend',recorded:Date.now(),campusId,requestId:randomUUID(),...records[0],owner:admin.profileId,
    due:'2028-05-01',notes:'New findings',action:'Findings'};
  await request(workflows,owner,{...work,items:[amend]});
  const conflicts=await request(workflows,owner,{...work,items:[observation,amend].map(i=>({...i,requestId:randomUUID()}))},409);
  assert.equal(conflicts.review.length,2);
  const quality=(item:object)=>({...work,items:[{campusId,recorded:Date.now(),requestId:randomUUID(),...item}]});
  const create=quality({op:'cycle',name:'School review',framework:'Local',deadline:'2028-05-01'});
  await request(workflows,parent,{...create,role:'PARENT',profileId:activeProfile.profileId},403);
  await request(workflows,other,create,403);
  await request(workflows,owner,create);
  await request(workflows,owner,create);
  const scopeKeys=[a.institutionId,campusId];
  const cycles=await db.query('SELECT id,revision FROM quality_cycles WHERE institution_id=$1 AND campus_id=$2',scopeKeys);
  assert.equal(cycles.rowCount,1);
  await request(workflows,owner,quality({op:'indicator',...cycles.rows[0],domain:'Learning',name:'Reading',
    owner:admin.profileId,weight:100,target:80}));
  const indicators=await db.query(`SELECT q.id,q.revision,i.id AS indicator FROM quality_cycles q JOIN quality_indicators i
    ON i.cycle_id=q.id AND i.institution_id=q.institution_id AND i.campus_id=q.campus_id
    WHERE q.institution_id=$1 AND q.campus_id=$2`,scopeKeys);
  assert.equal(indicators.rowCount,1);
  const assessment={op:'assessment',...indicators.rows[0],score:70,notes:'Reading sample',improvement:'Practice',due:'2028-04-01'};
  await request(workflows,owner,quality(assessment));
  await request(workflows,owner,quality(assessment),409);
  assert.equal((await db.query('SELECT id FROM quality_reviews WHERE institution_id=$1 AND campus_id=$2',scopeKeys)).rowCount,1);
  await request('sync-telemetry/workflows',owner,work);
  await request('sync-telemetry/workflows',owner,work);
  assert.equal((await db.query('SELECT id FROM facility_orders WHERE institution_id=$1 AND campus_id=$2',
    [a.institutionId,campusId])).rowCount,1);
  await request('sync-telemetry/workflows',owner,{...work,items:[{...repair,title:'Changed'}]},409);
  await request('sync-telemetry/workflows',owner,{...work,items:[{...repair,campusId:b.campusId}]},409);
  await request('sync-telemetry/workflows',other,work,403);
  await request('sync-telemetry/workflows',parent,offline);
  await request('sync-telemetry/workflows',parent,offline);
  assert.deepEqual((await request('notices',owner)).rows[0].engagement,{reads:1,acknowledged:1});
  assert.equal((await request('notices',other)).total,0);
  await request(detail,other,undefined,404);
  await request(detail+'?institutionId='+a.institutionId,other,undefined,403);
  await request('notices/archive',other,{institutionId:a.institutionId,noticeId},403);
  assert.equal((await request(detail,parent)).row.status,'PUBLISHED');
  const attachment=await db.query(`INSERT INTO circular_attachments(circular_id,file_name,file_url)
    VALUES($1,'Remote file','https://example.invalid/private.png') RETURNING id`,[noticeId]);
  const latest=(await request('notices',parent)).rows[0];
  assert.notEqual(latest.revision,current.revision);
  const stale=await request('sync-telemetry/workflows',parent,offline,409);
  assert.equal(stale.reasons[offline.items[0].requestId],'changed');
  const preview=await request(download,parent,{...a,role:'PARENT',profileId:activeProfile.profileId,images:true,notices:[]});
  assert.equal(preview.feeds.notices.changed[0].hasAttachments,true);
  assert(!JSON.stringify(preview).includes('example.invalid'));
  await db.query('DELETE FROM circular_attachments WHERE id=$1 AND circular_id=$2',[attachment.rows[0].id,noticeId]);
  const removed=(await request('notices',parent)).rows[0];
  assert.notEqual(removed.revision,latest.revision);
  const here=process.cwd();
  try{
    // Keep uploaded files inside the disposable release fixture.
    process.chdir(fixture);
    const mediaRequest={...a,role:'PARENT',profileId:activeProfile.profileId,images:true,media:true,notices:[]};
    const bundle:string[]=[];
    for(const [suffix,type,header] of [['mp3','audio/mpeg','ID3'],['mp4','video/mp4','\0\0\0\x0cftypisom'],['pdf','application/pdf','%PDF-1.4']]){
      const fileDataUrl='data:'+type+';base64,'+Buffer.concat([Buffer.from(header),Buffer.alloc(410000),Buffer.from('%%EOF')]).toString('base64');
      await request(detail+'/attachments',owner,{institutionId:a.institutionId,
        fileName:'fixture.'+suffix,mimeType:type,fileDataUrl});
      bundle.push(fileDataUrl);
      const result=await request(download,parent,{...mediaRequest,multiple:true});
      const [{id,revision,media}]=result.feeds.notices.changed;
      assert.ok(JSON.stringify(media)===JSON.stringify(bundle.length===1?fileDataUrl:bundle),'Missing authorized '+type);
      if(bundle.length>1)assert.equal((await request(download,parent,mediaRequest)).feeds.notices.changed[0].media,undefined);
      assert(!JSON.stringify(result).includes('/uploads/'));
      await request(download,other,mediaRequest,403);
      const unchanged=await request(download,parent,{...mediaRequest,multiple:true,notices:[{id,revision}]});
      assert.deepEqual(unchanged.feeds.notices.changed,[]);
    }
  }finally{process.chdir(here);}
  await request('notices/upsert',owner,{...edited,visibleUntil:'2020-01-01T00:00:00Z'});
  await request('notices/receipt',parent,{...ack,revision:removed.revision},404);
  assert.equal((await request('notices',parent)).total,0);
  await request('notices/archive',owner,{institutionId:a.institutionId,noticeId});
  assert.equal((await request('notices',parent)).total,0);
  await request('auth/logout',parent,{});
  await request('notices',parent,undefined,401);
  const ceo=await login(await school('E2E_PLATFORM'),'COMPANY_CEO','9000000014');
  const executive=await resolveTenantAccessFromToken({token:ceo});
  assert.ok(executive.ok);
  const actor=executive.access;
  const campus=actor.campusId!;
  const companyScope={profileId:actor.profileId,institutionId:actor.tenantId,campusId:campus,role:actor.roleCode};
  await request(download,ceo,{...companyScope,workspace:[],attendance:[]},403);
  const overview=await request(download,ceo,{...companyScope,workspace:[]});
  assert.deepEqual(Object.keys(overview.feeds),['workspace']);
  assert.deepEqual(await publishedEvents(db,actor.tenantId,campus,'2026-12-24'),[]);
  for(const roleCode of ['SECURITY','TECHNICIAN','STORE_MANAGER'])
    assert.equal(await dutyCount(db,{...actor,roleCode},campus),0);
  for(const roleCode of ['DRIVER','ATTENDANT','HOSTEL_WARDEN'])
    assert.deepEqual(await assignmentsForDuty(db,{...actor,roleCode},campus),[]);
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
  await roleMatrix();
  console.log('Gateway authentication, notice lifecycle, role and tenant isolation, logout passed');
}finally{
  server.close();
  stopInboxSignals();
  await db.end();
}
