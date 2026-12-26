import {db} from '../db.js';
import type {Client} from './people-import.js';
import {env} from '../config.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';

export type Scope={institutionId:string;campusId:string};
export type Context=Scope & {account:string;student?:string;manage:boolean};
const ids=(s:Scope)=>[s.institutionId,s.campusId];
const scope='institution_id=$1 AND campus_id=$2';
const key=()=>env.STUDENT_PII_SECRET;
export async function identities(institution:string,account:string,c:Client=db){
  return (await c.query(`SELECT st.id AS student,st.full_name AS name,st.campus_id AS campus,cp.name AS campus_name,
    NOT st.is_active AS graduate FROM students st JOIN auth_accounts a ON a.id=$2 AND (a.mobile=st.student_mobile OR st.import_mobile_lookup=contact_index(a.mobile))
    JOIN campuses cp ON cp.institution_id=$1 AND cp.id=st.campus_id AND cp.is_active
    WHERE st.institution_id=$1 AND NOT st.soft_deleted AND (st.is_active OR
      (SELECT kind FROM student_events WHERE institution_id=$1 AND campus_id=st.campus_id AND student_id=st.id
       AND kind IN ('Withdrawn','Alumni') ORDER BY created_at DESC,id DESC LIMIT 1)='Alumni')`,[institution,account])).rows as
    {student:string;campus:string;name:string;campus_name:string;graduate:boolean}[];
}
export async function member(c:Client,s:Context){
  return (await c.query(`SELECT id,batch,profession,listed,mentor,state FROM career_members
    WHERE ${scope} AND account=$3 AND student=$4`,[...ids(s),s.account,s.student])).rows[0];
}
export async function register(c:Client,s:Context,p:{batch:number;profession:string;listed:boolean;mentor:boolean}){
  return (await c.query(`INSERT INTO career_members(institution_id,campus_id,account,student,batch,profession,listed,mentor)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(institution_id,campus_id,student) DO UPDATE SET
    batch=excluded.batch,profession=excluded.profession,listed=excluded.listed,mentor=excluded.mentor,state='Pending'
    WHERE career_members.account=$3 AND career_members.state='Rejected' RETURNING id`,
    [...ids(s),s.account,s.student,p.batch,p.profession,p.listed,p.mentor])).rows[0]?.id;
}
export async function verify(c:Client,s:Context,id:string,state:string){
  return (await c.query(`UPDATE career_members SET state=$4 WHERE ${scope} AND id=$3 AND state='Pending' AND account<>$5`,
    [...ids(s),id,state,s.account])).rowCount;
}
export async function visibility(c:Client,s:Context,listed:boolean,mentor:boolean){
  return (await c.query(`UPDATE career_members SET listed=$5,mentor=$6 WHERE ${scope} AND account=$3
    AND student=$4 AND state='Approved' RETURNING id`,[...ids(s),s.account,s.student,listed,mentor])).rows[0]?.id;
}
export async function request(c:Client,s:Context,id:string,kind:string,question:string){
  return (await c.query(`INSERT INTO career_exchanges(institution_id,campus_id,sender,student,recipient,kind,question,state)
    SELECT $1,$2,$3,$4,id,$6,pgp_sym_encrypt($7,$8),CASE WHEN $6='Mentorship' THEN 'Review' ELSE 'Invited' END
    FROM career_members WHERE ${scope} AND id=$5 AND account<>$3 AND state='Approved' AND listed
      AND ($6='Connection' OR mentor) ON CONFLICT DO NOTHING RETURNING id`,
    [...ids(s),s.account,s.student,id,kind,question,key()])).rows[0]?.id;
}
export async function exchange(c:Client,s:Context,id:string){
  return (await c.query(`SELECT e.state,e.kind,e.sender=$4 AND e.student=$5 AS mine,
    m.account=$4 AND m.student=$5 AS recipient,e.sender=$4 OR m.account=$4 AS involved
    FROM career_exchanges e JOIN career_members m ON m.institution_id=$1 AND m.campus_id=$2 AND m.id=e.recipient
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.id=$3 FOR UPDATE OF e`,[...ids(s),id,s.account,s.student])).rows[0];
}
export async function respond(c:Client,s:Context,id:string,state:string,answer?:string){
  await c.query(`UPDATE career_exchanges SET state=$4,answer=coalesce(pgp_sym_encrypt($5,$6),answer)
    WHERE ${scope} AND id=$3`,[...ids(s),id,state,answer,key()]);
}
export async function publish(c:Client,s:Context,p:{kind:string;title:string;organization:string;description:string;deadline:string}){
  return (await c.query(`INSERT INTO career_posts(institution_id,campus_id,kind,title,organization,description,deadline)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...ids(s),p.kind,p.title,p.organization,p.description,p.deadline])).rows[0].id;
}
export async function close(c:Client,s:Context,id:string){
  return (await c.query(`UPDATE career_posts SET closed=true WHERE ${scope} AND id=$3 AND NOT closed`,[...ids(s),id])).rowCount;
}
export async function apply(c:Client,s:Context,id:string,statement:string){
  return (await c.query(`WITH post AS (SELECT id FROM career_posts WHERE ${scope} AND id=$3 AND NOT closed
    AND deadline>=timezone('Asia/Kolkata',now())::date AND kind<>'Guidance' FOR SHARE)
    INSERT INTO career_applications(institution_id,campus_id,post,account,student,statement)
    SELECT $1,$2,id,$4,$5,pgp_sym_encrypt($6,$7) FROM post ON CONFLICT DO NOTHING RETURNING id`,
    [...ids(s),id,s.account,s.student,statement,key()])).rows[0]?.id;
}
export async function advance(c:Client,s:Context,id:string,from:string,to:string){
  return (await c.query(`UPDATE career_applications a SET state=$5,updated_at=clock_timestamp()
    FROM career_posts p WHERE a.institution_id=$1 AND a.campus_id=$2 AND a.id=$3 AND a.state=$4
      AND p.institution_id=$1 AND p.campus_id=$2 AND p.id=a.post
      AND (CASE WHEN $6 THEN a.account<>$7 ELSE a.account=$7 AND a.student=$8 END)
    RETURNING p.title,p.kind,p.organization`,[...ids(s),id,from,to,s.manage,s.account,s.student])).rows[0];
}
export async function milestone(c:Client,s:Context,day:string,details:object){
  return (await c.query(`INSERT INTO career_milestones(institution_id,campus_id,account,student,day,details)
    VALUES($1,$2,$3,$4,$5,pgp_sym_encrypt($6,$7)) RETURNING id`,[...ids(s),s.account,s.student,day,JSON.stringify(details),key()])).rows[0].id;
}
export async function audit(c:Client,s:Context,a:Actor,action:string,id:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','ALUMNI',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'ALUMNI_'+action.toUpperCase(),JSON.stringify({campus:s.campusId,id})]);
}
