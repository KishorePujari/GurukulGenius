import { env } from '../config.js';
import { db } from '../db.js';
import { createInitialSetup } from './institution-setup.js';
import type { School, Starter, SetupDraft } from '../services/onboarding.js';

type Client = Pick<typeof db, 'query'>;
type Actor = {accountId: string; profileId: string};
type Owner = Actor & {tenantId:string;campusId:string|null};
export class SetupConflict extends Error {}

export async function transaction<T>(work: (client: Client) => Promise<T>) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function audit(client: Client, actor: Actor, institution: string, event: string, job: string) {
  await client.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,$4,'SUCCESS','ONBOARDING',$5,now())`,[institution,actor.accountId,actor.profileId,event,JSON.stringify({job})]);
}

export async function boards() {
  return (await db.query('SELECT id,board_code AS code,board_name AS name FROM product_boards WHERE is_active ORDER BY sort_order,board_name')).rows;
}

const ownerWhere='institution_id=$1 AND account_id=$2 AND profile_id=$3 AND campus_id IS NOT DISTINCT FROM $4::uuid';
const owner=(a:Owner)=>[a.tenantId,a.accountId,a.profileId,a.campusId];
const stale=()=>new SetupConflict('Setup has changed or is no longer available. Reopen the latest draft.');
function draftKey(){
  const key=env.STUDENT_PII_SECRET.trim();
  if(key.length<32)throw new SetupConflict('Draft storage is unavailable. Contact your administrator.');
  return 'onboarding:v1:'+key;
}
export async function drafts(a:Owner,page:number){
  return (await db.query(`SELECT id,revision,updated_at AS updated,
    pgp_sym_decrypt(payload,$5)::jsonb->>'name' AS name FROM onboarding_drafts
    WHERE ${ownerWhere} ORDER BY updated_at DESC,id LIMIT 11 OFFSET $6`,
    [...owner(a),draftKey(),(page-1)*10])).rows;
}
export async function openDraft(a:Owner,id:string,c:Client=db){
  const row=(await c.query(`SELECT revision,pgp_sym_decrypt(payload,$6)::jsonb AS data
    FROM onboarding_drafts WHERE ${ownerWhere} AND id=$5`,[...owner(a),id,draftKey()])).rows[0];
  if(!row)throw stale();
  return {...row.data,requestId:id,revision:row.revision};
}
export async function saveDraft(c:Client,a:Owner,d:SetupDraft){
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[d.requestId]);
    const args=[...owner(a),d.requestId,JSON.stringify(d),draftKey()];
    const sealed="pgp_sym_encrypt($6,$7,'cipher-algo=aes256')";
    const result=d.revision===0
      ? await c.query(`INSERT INTO onboarding_drafts(institution_id,account_id,profile_id,campus_id,id,payload)
          SELECT $1,$2,$3,$4,$5,${sealed} WHERE NOT EXISTS (SELECT FROM onboarding_jobs WHERE id=$5)
          ON CONFLICT DO NOTHING RETURNING revision`,args)
      : await c.query(`UPDATE onboarding_drafts SET payload=${sealed},revision=revision+1,updated_at=now()
          WHERE ${ownerWhere} AND id=$5 AND revision=$8 RETURNING revision`,[...args,d.revision]);
    if(!result.rowCount)throw stale();
    await audit(c,a,a.tenantId,'ONBOARDING_DRAFT_SAVED',d.requestId);
    return result.rows[0].revision;
}

const summary = `SELECT j.id, i.id AS "institutionId", i.code, i.name, j.template_code AS template, j.created_at AS created,
  CASE WHEN j.activated_at IS NOT NULL THEN 'Activated'
       WHEN j.expires_at <= now() THEN 'Expired' ELSE 'Pending' END AS invitation
  FROM onboarding_jobs j JOIN institutions i ON j.institution_id=i.id`;

export async function history(page: number, job?:string) {
  if (job) return (await db.query(summary+' WHERE j.id=$1',[job])).rows;
  return (await db.query(summary+' ORDER BY j.created_at DESC,j.id LIMIT 11 OFFSET $1',[(page-1)*10])).rows;
}

export async function provision(client: Client, actor: Owner, school: School, starter: Starter,
  code: string, logo: string | null, digest: string) {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[school.requestId]);
  const existing = (await client.query(summary+' WHERE j.id=$1 AND j.initiated_by=$2',[school.requestId,actor.accountId])).rows[0];
  if (existing) return {job:existing,replayed:true};
  if(school.revision){
    const consumed=await client.query(`DELETE FROM onboarding_drafts WHERE ${ownerWhere} AND id=$5 AND revision=$6`,
      [...owner(actor),school.requestId,school.revision]);
    if(!consumed.rowCount)throw stale();
  }else if((await client.query('SELECT FROM onboarding_drafts WHERE id=$1',[school.requestId])).rowCount)throw stale();
  const blocked = await client.query(`SELECT 1 FROM auth_accounts a
    WHERE a.mobile=$1 AND (NOT a.is_active OR a.is_locked OR EXISTS (
      SELECT 1 FROM auth_profiles p JOIN institutions i ON i.id=p.institution_id
      WHERE p.account_id=a.id AND upper(i.code)=$2))`,[school.mobile,env.DEMO_INSTITUTION_CODE]);
  if (blocked.rowCount) throw new SetupConflict('Choose an active, non-demo administrator account or a new mobile number.');
  const created = await client.query(`INSERT INTO institutions
    (code,name,title,short_title,logo_url,timezone,currency_code,default_language,otp_login_enabled,is_active,launch_state,core_defaults)
    VALUES ($1,$2,$2,$3,$4,'Asia/Kolkata','INR','en',false,true,'ONBOARDING',true) RETURNING id`,
    [code,school.name,school.shortName,logo]);
  const id = created.rows[0].id;
  await client.query('UPDATE institutions SET institution_type=$2 WHERE id=$1',[id,starter.code]);
  const sites=[school,...school.campuses||[]];
  const {campusId,academicYearId} = school.startDate&&school.endDate?await createInitialSetup(client,id,actor,{
    campusCode:'MAIN',campusName:school.campusName,yearCode:school.startDate.slice(0,4)+'-'+school.endDate.slice(0,4),
    startDate:school.startDate,endDate:school.endDate
  }):{campusId:(await client.query("INSERT INTO campuses(institution_id,code,name,is_active) VALUES ($1,'MAIN',$2,true) RETURNING id",
    [id,school.campusName])).rows[0].id,academicYearId:null};
  await client.query(`UPDATE campuses SET address_line1=$3, city=$4, state=$5, postal_code=$6, country='India'
    WHERE institution_id=$1 AND id=$2`,[id,campusId,school.address,school.city,school.state,school.pin]);
  const campusIds=[campusId];
  for(const branch of school.campuses||[]){
    const added=await client.query(`INSERT INTO campuses
      (institution_id,code,name,is_active,address_line1,city,state,postal_code,country)
      VALUES ($1,$2,$3,true,$4,$5,$6,$7,'India') RETURNING id`,
      [id,'CAMPUS'+(campusIds.length+1),branch.campusName,branch.address,branch.city,branch.state,branch.pin]);
    campusIds.push(added.rows[0].id);
  }
  const boardMap=sites.flatMap((site,i)=>(site.boardIds??(i===0&&school.boardId?[school.boardId]:[]))
    .map(board=>({campus:campusIds[i],board})));
  const boards=[...new Set(boardMap.map(b=>b.board))];
  if(boards.length){
    const saved=await client.query(`INSERT INTO institution_enabled_boards(institution_id,board_id,is_enabled,created_by,updated_by)
      SELECT $1,id,true,$3,$3 FROM product_boards WHERE id=ANY($2::uuid[]) AND is_active`,[id,boards,actor.accountId]);
    if(saved.rowCount!==boards.length)throw new SetupConflict('Board unavailable. Refresh the form.');
    await client.query('UPDATE campuses SET boards_configured=true WHERE institution_id=$1',[id]);
    await client.query(`INSERT INTO campus_enabled_boards(institution_id,campus_id,board_id)
      SELECT $1,campus,board FROM jsonb_to_recordset($2) AS b(campus uuid,board uuid)`,[id,JSON.stringify(boardMap)]);
  }
  const courses=new Map<string,string>();
  const entries=sites.flatMap((site,i)=>(site.classes||[]).map(group=>{
    const key=group.name.normalize('NFC').replace(/\s+/g,' ').toLowerCase();
    if(!courses.has(key))courses.set(key,group.name);
    return {campus:campusIds[i],course:courses.get(key),sections:group.sections||[]};
  }));
  if(entries.length){
    const policy = school.daily ? (await client.query(`INSERT INTO attendance_policies
      (institution_id,policy_code,policy_name,attendance_mode,created_by,updated_by)
      VALUES ($1,'DAILY','Daily attendance','DAILY',$2,$2) RETURNING id`,[id,actor.accountId])).rows[0].id : null;
    await client.query(`WITH requested AS (
      SELECT * FROM jsonb_to_recordset($2) AS r(campus uuid,course text,sections jsonb)
    ), courses AS (
      INSERT INTO institution_courses(institution_id,course_code,course_name,sort_order,attendance_policy_id)
      SELECT $1,'C'||n,label,n,$5 FROM unnest($4::text[]) WITH ORDINALITY AS s(label,n) RETURNING id,course_name
    ), offerings AS (
      INSERT INTO campus_course_offerings(institution_id,campus_id,course_id,academic_year_id,is_enabled,is_active,seats_filled)
      SELECT $1,r.campus,k.id,$3,true,true,0 FROM requested r JOIN courses k ON k.course_name=r.course
      RETURNING id,course_id,campus_id
    ), labels AS (
      SELECT o.*,n,nullif(item->>'code','') AS code,nullif(item->>'name','') AS title,
        coalesce(nullif(item->>'displayName',''),nullif(item->>'name',''),item->>'code') AS label,
        (item->>'capacity')::int AS seats
      FROM offerings o JOIN courses k ON o.course_id=k.id JOIN requested r ON r.campus=o.campus_id AND r.course=k.course_name
      CROSS JOIN LATERAL jsonb_array_elements(r.sections) WITH ORDINALITY AS s(item,n)
    ), created AS (
      INSERT INTO campus_course_sections(campus_id,course_id,campus_course_offering_id,section_name,section_code,section_title,sort_order,is_active)
      SELECT campus_id,course_id,id,label,code,title,n,true FROM labels RETURNING id,campus_id,campus_course_offering_id,section_name
    ) INSERT INTO admission_limits(institution_id,campus_id,section_id,seats)
      SELECT $1,c.campus_id,c.id,l.seats FROM created c JOIN labels l ON l.id=c.campus_course_offering_id
      AND l.label=c.section_name WHERE l.seats IS NOT NULL`,[id,JSON.stringify(entries),academicYearId,[...courses.values()],policy]);
  }
  const key = [school.name,school.address,school.pin].map(s=>s.replace(/\s+/g,' ').toLowerCase()).join('|');
  await client.query(`INSERT INTO onboarding_jobs
    (id,institution_id,campus_id,initiated_by,template_code,school_key,admin_name,mobile_digest,invitation_hash,expires_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,crypt($8,gen_salt('bf',10)),$9,now()+interval '48 hours')`,
    [school.requestId,id,campusId,actor.accountId,school.template,key,school.adminName,school.mobile,digest]);
  await audit(client,actor,id,'SCHOOL_PROVISIONED',school.requestId);
  const job = (await client.query(summary+' WHERE j.id=$1 AND j.institution_id=$2',[school.requestId,id])).rows[0];
  return {job,replayed:false};
}

export async function rotate(client: Client, actor: Actor, job: string, digest: string) {
  const result = await client.query(`UPDATE onboarding_jobs j SET invitation_hash=$2,expires_at=now()+interval '48 hours'
    FROM institutions i WHERE j.id=$1 AND j.institution_id=i.id AND i.is_active AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED') AND j.activated_at IS NULL
    RETURNING j.institution_id`,[job,digest]);
  if (!result.rowCount) throw new SetupConflict('Invitation no longer available.');
  await audit(client,actor,result.rows[0].institution_id,'ADMIN_INVITATION_REPLACED',job);
}

export async function claim(client: Client, digest: string, mobile: string, password: string, existing: boolean, demoCode: string) {
  const denied = new SetupConflict('Check the invitation, account option, mobile and password. The link may have expired.');
  const job = (await client.query(`SELECT j.* FROM onboarding_jobs j
    JOIN institutions i ON i.id=j.institution_id AND i.is_active AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN campuses c ON c.id=j.campus_id AND c.institution_id=i.id AND c.is_active
    WHERE j.invitation_hash=$1 AND j.activated_at IS NULL AND j.expires_at>now()
      AND j.mobile_digest=crypt($2,j.mobile_digest) FOR UPDATE OF j`,[digest,mobile])).rows[0];
  if (!job) throw denied;
  const enabled = await client.query(`SELECT c.feature_code FROM product_capabilities c
    WHERE c.feature_code IN ('INSTITUTION_ONBOARDING','USERS_MANAGEMENT') AND c.is_active
      AND NOT EXISTS (SELECT 1 FROM feature_flags f WHERE f.feature_code=c.feature_code AND NOT f.is_enabled
        AND ((f.scope_type='PRODUCT' AND f.scope_ref_id IS NULL)
          OR (f.scope_type='INSTITUTION' AND f.scope_ref_id=$1)
          OR (f.scope_type='CAMPUS' AND f.scope_ref_id=$2)))`,[job.institution_id,job.campus_id]);
  if (enabled.rowCount!==2) throw denied;
  const account = existing
    ? await client.query(`SELECT a.id FROM auth_accounts a WHERE a.mobile=$1 AND a.is_active AND NOT a.is_locked
        AND a.password_hash=crypt($2,a.password_hash) AND NOT EXISTS (
          SELECT 1 FROM auth_profiles p JOIN institutions i ON i.id=p.institution_id
          WHERE p.account_id=a.id AND (upper(i.code)=$3 OR i.id=$4)
        ) FOR UPDATE OF a`,[mobile,password,demoCode,job.institution_id])
    : await client.query(`INSERT INTO auth_accounts(mobile,password_hash,password_state,password_changed_at,is_mobile_verified)
        VALUES ($1,crypt($2,gen_salt('bf',12)),'USER_SET',now(),false) ON CONFLICT (mobile) DO NOTHING RETURNING id`,[mobile,password]);
  if (!account.rowCount) throw denied;
  const accountId = account.rows[0].id;
  // Previously issued sessions must not inherit a newly elevated role.
  if (existing) await client.query('UPDATE auth_sessions SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL',[accountId]);
  const profile = await client.query(`INSERT INTO auth_profiles(account_id,institution_id,display_name,profile_type,is_default)
    VALUES ($1,$2,$3,'SYSTEM',$4) RETURNING id`,[accountId,job.institution_id,job.admin_name,!existing]);
  const profileId = profile.rows[0].id;
  const role = await client.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code='SUPER_ADMIN' AND is_active`,[profileId]);
  if (role.rowCount!==1) throw new SetupConflict('Administrator role unavailable. Contact support.');
  await client.query(`INSERT INTO auth_profile_campuses(profile_id,campus_id,is_active)
    SELECT $1,id,true FROM campuses WHERE institution_id=$2 AND is_active`,[profileId,job.institution_id]);
  await client.query(`UPDATE onboarding_jobs SET invitation_hash=NULL, activated_at=now()
    WHERE id=$1 AND institution_id=$2`,[job.id,job.institution_id]);
  await audit(client,{accountId,profileId},job.institution_id,'ADMIN_INVITATION_ACCEPTED',job.id);
}
