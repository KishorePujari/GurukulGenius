import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {db} from '../src/db.js';
import {createWebhookSignature} from '../src/utils/webhook-signature.js';
import {resetFixtureBuckets} from '../src/middleware/rate-limit.js';

type School={institutionId:string;campusId:string};
type User={accountId:string;password:string;activeProfile:{profileId:string}};
const secret=()=>randomBytes(32).toString('hex');

export async function checkSeparateContracts(base:string,inventory:string[],s:School,other:School,sibling:string,
  section:string,user:User,peer:User,owner:string){
  const checked=new Set<string>();
  async function call(path:string,status:number,body?:object,token='',headers:Record<string,string>={}){
    const url=new URL(path,base);
    assert.equal(url.origin,new URL(base).origin);
    const method=body?'POST':'GET';
    const response=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json',...token?{Authorization:'Bearer '+token}:{},...headers},
      body:body?JSON.stringify(body):undefined});
    const key=method+' '+url.pathname.replace(/(payment-callback\/)\S+$/,'$1:school');
    assert.equal(response.status,status,key+' returned '+response.status);
    if(inventory.includes(key))checked.add(key);
    if(url.pathname.startsWith('/v1/public-'))assert.match(response.headers.get('cache-control')||'',/no-store/);
    const text=await response.text();
    if(response.headers.get('content-type')?.includes('application/json')){
      const json=JSON.parse(text);
      if(status===200)assert.equal(json.ok,true,key);
      return json;
    }
    if(status===200)assert(text.length>0);
  }
  for(const file of ['apply.html','apply.css','apply.js','registration-fields.js','donate.html','donate.css','donate.js','public-theme.css','public-theme.js'])
    await call('/'+file,200);
  for(const path of ['health','ready','auth'])await call(path,200);
  const mobile='9167771111',profileId=user.activeProfile.profileId;
  await call('auth/demo/roles',400);
  await call('auth/demo/start',400,{roleCode:'TEACHER'});
  assert.equal((await call('auth/login/options?mobile='+mobile,200)).otpEnabled,false);
  await call('auth/otp/request',401,{mobile});
  await call('auth/otp/verify',401,{mobile,otp:'000000'});
  const {token,refreshToken,activeProfile}=await call('auth/login',200,{mobile,password:user.password});
  assert.equal(activeProfile.offlineAccessDays,7);
  assert(Math.abs(Date.now()-activeProfile.verifiedAtMs)<30000);
  assert(token&&refreshToken);
  await call('auth/profile/select',401,{token,profileId:peer.activeProfile.profileId});
  for(const path of ['bootstrap','context']){
    const ctx=await call('auth/me/'+path,200,undefined,token);
    assert.equal(ctx.activeProfile.profileId,profileId);
    assert.equal(ctx.activeProfile.tenantId,s.institutionId);
  }
  await call('auth/me/effective-access',200,undefined,token);
  const nav={...s,profileId,pins:[]};
  await call('auth/me/navigation',200,nav,token);
  for(const change of [other,{campusId:sibling},{profileId:peer.activeProfile.profileId}])
    await call('auth/me/navigation',403,{...nav,...change},token);
  await db.query('UPDATE institutions SET offline_access_days=1 WHERE id=$1',[s.institutionId]);
  const renewed=await call('auth/refresh',200,{refreshToken});
  assert.equal(renewed.activeProfile.offlineAccessDays,1);
  assert(renewed.activeProfile.verifiedAtMs>=activeProfile.verifiedAtMs);
  await db.query('UPDATE institutions SET offline_access_days=7 WHERE id=$1',[s.institutionId]);
  await call('auth/refresh',401,{refreshToken});
  await call('auth/me/context',401,undefined,token);
  await call('auth/logout',200,{token:renewed.token});
  await call('auth/password/change',401,{token:renewed.token,currentPassword:user.password,newPassword:secret()});
  await call('auth/refresh',401,{refreshToken:renewed.refreshToken});
  await call('auth/password/reset/request',200,{mobile});
  await call('auth/password/reset/confirm',400,{mobile,resetToken:secret(),newPassword:secret()});
  const reset={mobile,institutionCode:'POLICY_OTHER',identityType:'STAFF_EMPLOYEE',identityValue:'Fixture',dateOfBirth:'1990-01-01'};
  for(const op of ['recovery','approval/request'])await call('auth/password/reset/'+op,400,reset);
  assert.equal((await db.query('SELECT FROM auth_password_reset_approval_requests WHERE institution_id=$1 AND mobile=$2',
    [other.institutionId,mobile])).rowCount,0);
  for(const path of ['invitations/activate','onboarding/activate'])
    await call(path,409,{invitation:secret(),mobile,existing:false,password:secret()});

  resetFixtureBuckets();
  async function delivery(scope:School,actor:User,message:string){
    const {rows}=await db.query(`INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,title,message_body,current_channel,status)
      VALUES($1,$2,$3,$4,'Fixture','Fixture','SMS','SENT') RETURNING id`,
      [scope.institutionId,scope.campusId,actor.activeProfile.profileId,actor.accountId]);
    await db.query(`INSERT INTO channel_delivery_logs(institution_id,notification_id,profile_id,channel_type,provider_code,provider_message_id,status)
      VALUES($1,$2,$3,'SMS','MATRIX',$4,'SENT')`,[scope.institutionId,rows[0].id,actor.activeProfile.profileId,message]);
    return rows[0].id;
  }
  const message=randomUUID(),collision=randomUUID(),outside=randomUUID();
  const delivered=await delivery(s,user,message);
  const blocked=[await delivery(s,user,collision),await delivery(other,peer,collision),
    await delivery({...s,campusId:sibling},user,outside)];
  for(const prefix of ['/v1/notifications','/api/notifications','/v1/api/notifications']){
    const path=prefix+'/callbacks/delivery';
    const payload={providerCode:'MATRIX',providerMessageId:message,status:'DELIVERED'};
    await call(path,401,payload);
    for(const providerMessageId of [message,collision,outside]){
      const body={...payload,providerMessageId};
      const timestamp=String(Math.floor(Date.now()/1000));
      const signature=createWebhookSignature(process.env.WEBHOOK_SIGNATURE_SECRET!,body,timestamp);
      const headers={'x-gg-signature':'t='+timestamp+',v1='+signature};
      await call(path,401,{...body,status:'FAILED'},'',headers);
      assert.deepEqual(await call(path,200,body,'',headers),{ok:true});
    }
  }
  assert.equal((await db.query("SELECT FROM notifications WHERE id=ANY($1::uuid[]) AND status='SENT'",[blocked])).rowCount,3);
  assert.equal((await db.query("SELECT FROM notifications WHERE id=$1 AND status='DELIVERED'",[delivered])).rowCount,1);
  assert.equal((await db.query("SELECT FROM channel_delivery_logs WHERE notification_id=$1 AND status='CALLBACK_RECEIVED'",[delivered])).rowCount,1);
  const event={event:'payment_link.created'};
  const signature=createHmac('sha256',JSON.parse(process.env.FEE_RAZORPAY_SCHOOLS!)[s.institutionId].webhook)
    .update(JSON.stringify(event)).digest('hex');
  const signed={'x-razorpay-signature':signature};
  await call('fees/payment-callback/'+s.institutionId,204,event,'',signed);
  await call('fees/payment-callback/'+other.institutionId,403,event,'',signed);
  await call('fees/payment-callback/'+s.institutionId,403,{event:'changed'},'',signed);

  const {id:portal}=await call('enrollment/publish',200,{...s,mode:'admissions',section,amount:0,plan:null,open:true},owner);
  const form={...s,portal,key:secret(),amount:0,first:'Public',last:'Student',parent:'Fixture',relation:'Mother',
    mobile,dob:'2018-04-01',gender:'OTHER',previous:'School',declared:true};
  await call('public-admissions/info',200,{...s,portal});
  await call('public-admissions/save',200,form);
  await call('public-admissions/resume',200,form);
  const before=await call('public-admissions/status',200,form);
  assert.equal(before.status,'Applied');
  const another={...form,key:secret(),first:'Another'};
  await call('public-admissions/apply',200,another);
  assert.notEqual((await call('public-admissions/status',200,another)).id,before.id);
  for(const op of ['info','save','apply','status','upload','resume','pay','accept']){
    resetFixtureBuckets();
    for(const wrong of [other,{campusId:sibling}])await call('public-admissions/'+op,409,{...form,...wrong});
    if(!['save','apply','info'].includes(op))await call('public-admissions/'+op,409,{...form,key:secret()});
  }
  assert.deepEqual(await call('public-admissions/status',200,form),before);
  const campaign=await call('giving/create',200,{...s,kind:'Donation',title:'Public fixture',purpose:'Books',goal:10000,deadline:'2099-01-01'},owner);
  await call('giving/publish',200,{...s,id:campaign.id},owner);
  const code=(await db.query('SELECT public_code FROM giving_campaigns WHERE id=$1 AND institution_id=$2 AND campus_id=$3',
    [campaign.id,s.institutionId,s.campusId])).rows[0].public_code;
  const gift={institutionId:s.institutionId,code,key:secret(),mode:'test',cycles:1,amount:500,consent:true};
  await call('public-giving/campaign',200,gift);
  await call('public-giving/start',200,gift);
  await call('public-giving/status',200,gift);
  for(const op of ['campaign','start','status','cancel','pdf','impact','certificate']){
    await call('public-giving/'+op,409,{...gift,institutionId:other.institutionId});
    if(!['campaign','start'].includes(op))await call('public-giving/'+op,409,{...gift,key:secret()});
  }
  assert.deepEqual(inventory.filter(key=>!checked.has(key)),[],'Missing non-matrix contracts');
  console.log('Separate contracts checked:',checked.size,'including 8 static assets');
}
