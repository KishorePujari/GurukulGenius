import { db } from '../db.js';
import { env } from '../config.js';
import { SetupConflict } from './onboarding.js';
import type { Client } from './people-import.js';

export type Scope = {institutionId:string;campusId:string};
type Actor = {accountId:string;profileId:string};
export const denied = () => new SetupConflict('Invitation unavailable. Verify the mobile, password and account option or request a new link.');

export async function schoolsFor(id:string,company:boolean) {
  return (await db.query(`SELECT id,name,code FROM institutions WHERE (id=$1 OR $2) AND is_active
    AND launch_state NOT IN ('ARCHIVED','SUSPENDED') AND upper(code)<>$3 ORDER BY name,id`,
    [id,company,env.DEMO_INSTITUTION_CODE])).rows;
}

export async function enabled(client:Client,s:Scope,student:boolean) {
  const flags = ['USER_INVITATIONS','USERS_MANAGEMENT'];
  if (student) flags.push('STUDENT_INVITATIONS');
  const result = await client.query(`SELECT cap.feature_code FROM product_capabilities cap
    JOIN institutions i ON i.id=$1 AND i.is_active AND i.launch_state NOT IN ('ARCHIVED','SUSPENDED')
    JOIN campuses c ON c.id=$2 AND c.is_active AND c.institution_id=i.id
    WHERE cap.is_active AND cap.feature_code=ANY($3) AND upper(i.code)<>$4
      AND NOT EXISTS(SELECT FROM feature_flags f WHERE f.feature_code=cap.feature_code AND NOT f.is_enabled AND
        (f.scope_type='PRODUCT' OR (f.scope_type='INSTITUTION' AND f.scope_ref_id=i.id)
          OR (f.scope_type='CAMPUS' AND f.scope_ref_id=c.id)))`,
    [s.institutionId,s.campusId,flags,env.DEMO_INSTITUTION_CODE]);
  return result.rowCount===flags.length;
}

const roster = `WITH contacts AS (
  SELECT DISTINCT ON (v.role_code,v.lookup) v.* FROM school_invite_contacts v
  JOIN roles r ON r.role_code=v.role_code AND r.is_active
  WHERE v.institution_id=$1 AND v.campus_id=$2 AND (v.role_code<>'STUDENT' OR $3)
    AND (v.imported_mobile IS NOT NULL OR v.mobile ~ '^[0-9]{10,15}$') AND nullif(trim(v.name),'') IS NOT NULL
  ORDER BY v.role_code,v.lookup,v.source_id
), candidates AS (
  SELECT c.*,j.id AS invitation_id,j.updated_at,
    CASE WHEN j.activated_at IS NOT NULL OR EXISTS(
      SELECT FROM auth_accounts a JOIN auth_profiles p ON p.account_id=a.id
      JOIN auth_profile_roles pr ON pr.profile_id=p.id JOIN roles r ON r.id=pr.role_id
      WHERE p.institution_id=$1 AND (p.campus_id=$2 OR p.campus_id IS NULL)
      AND r.role_code=c.role_code AND contact_index(a.mobile)=c.lookup
     ) THEN CASE WHEN j.activated_at IS NOT NULL THEN 'Activated' ELSE 'Linked' END WHEN j.revoked_at IS NOT NULL THEN 'Revoked'
      WHEN j.expires_at<=now() THEN 'Expired' WHEN j.id IS NOT NULL THEN 'Pending' ELSE 'Not invited' END AS status,
    CASE WHEN j.sent_at IS NOT NULL THEN 'Sent' WHEN j.delivery IS NOT NULL THEN 'Queued'
      WHEN j.attempts>=5 THEN 'Failed' ELSE '' END AS dispatch
  FROM contacts c LEFT JOIN user_invitations j ON j.institution_id=$1 AND j.campus_id=$2
    AND j.role_code=c.role_code AND j.mobile_lookup=c.lookup
)`;

export async function importContacts(client:Client,s:Scope,students:boolean,items:{phone:string;role:string}[]){
  return (await client.query(roster+` SELECT c.*,i.phone FROM candidates c
    JOIN jsonb_to_recordset($4) AS i(phone text,role text) ON c.lookup=contact_index(i.phone) AND c.role_code=i.role`,
    [s.institutionId,s.campusId,students,JSON.stringify(items)])).rows;
}

export async function admittedParent(client:Client,s:Scope,studentId:string) {
  // Use the same representative as the invitations list, even for siblings.
  return (await client.query(roster+` SELECT * FROM candidates c WHERE c.role_code='PARENT'
    AND EXISTS (SELECT FROM student_parents p JOIN students st ON st.id=p.student_id
      WHERE st.id=$4 AND st.institution_id=$1 AND st.campus_id=$2 AND p.mobile_lookup=c.lookup)`,
    [s.institutionId,s.campusId,false,studentId])).rows[0];
}

const parentFilter=(param:5|7)=>`AND ($${param}::uuid IS NULL OR (role_code='PARENT' AND EXISTS (
        SELECT FROM students st JOIN student_parents p ON p.student_id=st.id
        WHERE st.id=$${param} AND st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
          AND coalesce(p.mobile_lookup,contact_index(p.mobile_number))=candidates.lookup)))`;

export async function list(s:Scope,students:boolean,search:string,page:number,status='',studentId?:string) {
  return (await db.query(roster+` SELECT source_id AS id,name,role_code AS role,'******'||right(mobile,4) AS masked,
    status,dispatch,updated_at AS version FROM candidates
    WHERE strpos(lower(name||' '||role_code),lower($4))>0 AND ($6='' OR status=$6)
      ${parentFilter(7)}
    ORDER BY name,source_id LIMIT 26 OFFSET $5`,
    [s.institutionId,s.campusId,students,search,(page-1)*25,status,studentId])).rows;
}

export async function selected(client:Client,s:Scope,students:boolean,ids:string[],studentId?:string) {
  await client.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[s.institutionId]);
  const rows = (await client.query(roster+` SELECT * FROM candidates WHERE source_id=ANY($4::uuid[]) ${parentFilter(5)}`,
    [s.institutionId,s.campusId,students,ids,studentId])).rows;
  if (rows.length!==ids.length) throw new SetupConflict('Contacts changed. Refresh and select again.');
  return rows;
}

async function audit(client:Client,s:Scope,a:Actor,id:string,event:string) {
  await client.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','USER_INVITATIONS',$5,now())`,
    [s.institutionId,a.accountId,a.profileId,event,JSON.stringify({id,campusId:s.campusId})]);
}

export async function revoke(client:Client,s:Scope,a:Actor,id:string) {
  const result = await client.query(`UPDATE user_invitations SET revoked_at=now(),updated_at=now(),token_hash=NULL,delivery=NULL
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND activated_at IS NULL AND revoked_at IS NULL`,
    [s.institutionId,s.campusId,id]);
  if (!result.rowCount) throw denied();
  await audit(client,s,a,id,'INVITATION_REVOKED');
}

export async function issue(client:Client,s:Scope,a:Actor,contact:any,hash:string,channel:string,payload:string|null) {
  const result = await client.query(`INSERT INTO user_invitations(institution_id,campus_id,role_code,mobile_lookup,token_hash,expires_at,created_by,channel,delivery)
    VALUES ($1,$2,$3,$4,$5,now()+interval '48 hours',$6,$7,pgp_sym_encrypt($8,$9))
    ON CONFLICT(institution_id,campus_id,role_code,mobile_lookup) DO UPDATE SET
      token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_by=excluded.created_by,
      revoked_at=NULL,updated_at=now(),delivery=excluded.delivery,channel=excluded.channel,attempts=0,next_attempt=now(),sent_at=NULL
    WHERE user_invitations.activated_at IS NULL RETURNING id`,
    [s.institutionId,s.campusId,contact.role_code,contact.lookup,hash,a.profileId,channel,payload,env.STUDENT_PII_SECRET]);
  if (!result.rowCount) throw denied();
  await audit(client,s,a,result.rows[0].id,'INVITATION_ISSUED');
}

export async function accept(client:Client,hash:string,mobile:string,password:string,existing:boolean) {
  const row = (await client.query(`SELECT j.*,v.name FROM user_invitations j JOIN school_invite_contacts v
    ON v.institution_id=j.institution_id AND v.campus_id=j.campus_id AND v.role_code=j.role_code AND v.lookup=j.mobile_lookup
    WHERE j.token_hash=$1 AND j.expires_at>now() AND j.revoked_at IS NULL AND j.activated_at IS NULL
    AND j.mobile_lookup=contact_index($2) ORDER BY v.source_id LIMIT 1 FOR UPDATE OF j`,[hash,mobile])).rows[0];
  if (!row) throw denied();
  const s = {institutionId:row.institution_id,campusId:row.campus_id};
  if (!await enabled(client,s,row.role_code==='STUDENT')) throw denied();
  const account = existing ? await client.query(`SELECT a.id FROM auth_accounts a
      WHERE mobile=$1 AND is_active AND NOT is_locked AND password_hash=crypt($2,password_hash)
      AND NOT EXISTS(SELECT FROM auth_profiles p JOIN institutions i ON i.id=p.institution_id
        WHERE p.account_id=a.id AND upper(i.code)=$3) FOR UPDATE OF a`,[mobile,password,env.DEMO_INSTITUTION_CODE])
    : await client.query(`INSERT INTO auth_accounts(mobile,password_hash,password_state,password_changed_at,is_mobile_verified)
        VALUES($1,crypt($2,gen_salt('bf',12)),'USER_SET',now(),false) ON CONFLICT(mobile) DO NOTHING RETURNING id`,[mobile,password]);
  if (!account.rowCount) throw denied();
  const accountId = account.rows[0].id;
  const type = ['PARENT','STUDENT'].includes(row.role_code)?row.role_code:'STAFF';
  const created = await client.query(`INSERT INTO auth_profiles(account_id,institution_id,campus_id,display_name,profile_type,is_default)
    SELECT $1,$2,$3,$4,$5,$6 WHERE NOT EXISTS (
      SELECT FROM auth_profiles p JOIN auth_profile_roles pr ON pr.profile_id=p.id JOIN roles r ON r.id=pr.role_id
      WHERE p.account_id=$1 AND p.institution_id=$2 AND (p.campus_id=$3 OR p.campus_id IS NULL) AND r.role_code=$7
    ) RETURNING id`,[accountId,s.institutionId,s.campusId,row.name,type,!existing,row.role_code]);
  if (!created.rowCount) throw denied();
  const profileId = created.rows[0].id;
  const grant = await client.query(`INSERT INTO auth_profile_roles(profile_id,role_id,is_primary,is_active)
    SELECT $1,id,true,true FROM roles WHERE role_code=$2 AND is_active`,[profileId,row.role_code]);
  if (!grant.rowCount) throw denied();
  await client.query('INSERT INTO auth_profile_campuses(profile_id,campus_id,is_active) VALUES ($1,$2,true)',[profileId,s.campusId]);
  await client.query(`UPDATE user_invitations SET profile_id=$1,activated_at=now(),token_hash=NULL,delivery=NULL,updated_at=now()
    WHERE id=$2 AND institution_id=$3`,[profileId,row.id,s.institutionId]);
  if (existing) await client.query('UPDATE auth_sessions SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL',[accountId]);
  await audit(client,s,{accountId,profileId},row.id,'INVITATION_ACCEPTED');
}
