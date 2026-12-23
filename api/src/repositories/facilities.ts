import type {Client} from './people-import.js';
import type {Store} from './procurement.js';
import {SetupConflict} from './onboarding.js';
import type {Contract,Plan,Complaint} from '../services/facilities.js';
import {db} from '../db.js';

const keys=(s:Store)=>[s.institutionId,s.campusId];
const where='institution_id=$1 AND campus_id=$2';
const technicians=`SELECT DISTINCT p.id,p.display_name AS name FROM auth_profiles p
 JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
 JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active AND pr.is_primary
 JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code IN ('TECHNICIAN','STORE_MANAGER','CAMPUS_ADMIN','SUPER_ADMIN')
 WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.is_active AND p.profile_type='STAFF'`;
export async function choices(c:Client,s:Store){
  return {technicians:(await c.query(technicians+' ORDER BY name,p.id',keys(s))).rows,
    contracts:(await c.query(`SELECT id,reference||' / '||vendor AS name,starts::text,expires::text FROM facility_contracts
      WHERE `+where+` AND expires>=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY reference`,keys(s))).rows};
}
export async function validate(c:Client,s:Store,p:{technician:string;contract?:string;due:string}){
  if(!(await c.query(technicians+' AND p.id=$3',[...keys(s),p.technician])).rowCount)
    throw new SetupConflict('Select an active technician profile from this campus.');
  if(p.contract&&!(await c.query(`SELECT FROM facility_contracts WHERE `+where+` AND id=$3 AND $4 BETWEEN starts AND expires`,
    [...keys(s),p.contract,p.due])).rowCount)throw new SetupConflict('Contract does not cover this campus and due date.');
}
export async function contract(c:Client,s:Store,actor:string,p:Contract){
  return (await c.query(`INSERT INTO facility_contracts(institution_id,campus_id,reference,vendor,coverage,starts,expires,amount,creator)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[...keys(s),p.reference,p.vendor,p.coverage,p.starts,p.expires,p.amount,actor])).rows[0].id;
}
export async function plan(c:Client,s:Store,actor:string,p:Plan){
  await validate(c,s,p);
  if(p.tag&&!(await c.query('SELECT FROM asset_register WHERE '+where+' AND tag=$3',[...keys(s),p.tag])).rowCount)
    throw new SetupConflict('Asset tag not found at this campus.');
  return (await c.query(`INSERT INTO facility_plans(institution_id,campus_id,title,location,tag,contract_id,due,frequency,technician,creator)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,[...keys(s),p.title,p.location,p.tag,p.contract,p.due,p.frequency,p.technician,actor])).rows[0].id;
}
export async function stop(c:Client,s:Store,id:string){
  const r=await c.query('UPDATE facility_plans SET active=false WHERE '+where+' AND id=$3 AND active RETURNING tag',[...keys(s),id]);
  if(!r.rowCount)throw new SetupConflict('Plan not active.');
  return r.rows[0].tag as string|null;
}
export async function report(c:Client,s:Store,actor:string,p:Complaint){
  return (await c.query(`INSERT INTO facility_orders(institution_id,campus_id,title,location,details,priority,creator)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...keys(s),p.title,p.location,p.details,p.priority,actor])).rows[0].id;
}
export async function event(c:Client,s:Store,id:string,version:number,actor:string,action:string,note:string){
  await c.query(`INSERT INTO facility_events(institution_id,campus_id,order_id,version,actor,action,note)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[...keys(s),id,version,actor,action,note]);
}
const orderScope=`o.institution_id=$1 AND o.campus_id=$2 AND ($3 OR o.creator=$4 OR o.technician=$4)`;
export async function order(c:Client,s:Store,actor:string,manage:boolean,id:string){
  const row=(await c.query(`SELECT o.*,p.frequency,p.tag,p.active,b.state AS bill_state
    FROM facility_orders o LEFT JOIN facility_plans p ON p.institution_id=$1 AND p.campus_id=$2 AND p.id=o.plan_id
    LEFT JOIN expense_bills b ON b.institution_id=$1 AND b.campus_id=$2 AND b.id=o.bill_id
    WHERE `+orderScope+' AND o.id=$5 FOR UPDATE OF o',[...keys(s),manage,actor,id])).rows[0];
  if(!row)throw new SetupConflict('Work order unavailable.');
  return row;
}
export async function history(c:Client,s:Store,actor:string,manage:boolean,id:string){
  return (await c.query(`SELECT e.version,e.action,e.note,e.created_at FROM facility_events e JOIN facility_orders o
    ON o.id=e.order_id AND e.institution_id=$1 AND e.campus_id=$2 WHERE `+orderScope+` AND o.id=$5
    ORDER BY e.version DESC LIMIT 100`,[...keys(s),manage,actor,id])).rows;
}
export async function change(c:Client,s:Store,id:string,version:number,state:string,assign?:{technician:string;due:string;contract?:string;manager:string},bill?:string){
  const r=await c.query(`UPDATE facility_orders SET version=version+1,state=$5,technician=coalesce($6,technician),
    due=coalesce($7,due),manager=coalesce($8,manager),contract_id=CASE WHEN $6::uuid IS NULL THEN contract_id ELSE $9 END,
    bill_id=coalesce($10,bill_id) WHERE `+where+' AND id=$3 AND version=$4',
    [...keys(s),id,version,state,assign?.technician,assign?.due,assign?.manager,assign?.contract,bill]);
  if(!r.rowCount)throw new SetupConflict('Order changed. Refresh first.');
}
export async function advance(c:Client,s:Store,id:string,due:string){
  await c.query('UPDATE facility_plans SET due=$4 WHERE '+where+' AND id=$3 AND active',[...keys(s),id,due]);
}
export async function list(c:Client,s:Store,actor:string,manage:boolean,p:{tab:string;page:number;q:string;state:string}){
  const args=[...keys(s),p.page*25,'%'+p.q+'%'];
  if(manage&&p.tab==='contracts')return (await c.query(`SELECT id,reference,vendor,coverage,amount,starts::text,expires::text
    FROM facility_contracts WHERE `+where+` AND (reference ILIKE $4 OR vendor ILIKE $4) ORDER BY expires DESC,id LIMIT 26 OFFSET $3`,args)).rows;
  if(manage&&p.tab==='plans')return (await c.query(`SELECT p.id,p.title,p.location,p.due::text,p.tag,p.active,p.frequency,
    t.display_name AS assigned,k.reference,k.expires::text FROM facility_plans p JOIN auth_profiles t ON t.institution_id=$1 AND t.id=p.technician
    LEFT JOIN facility_contracts k ON k.institution_id=$1 AND k.campus_id=$2 AND k.id=p.contract_id
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND (p.title ILIKE $4 OR p.location ILIKE $4 OR p.tag ILIKE $4)
    ORDER BY p.active DESC,p.due,p.id LIMIT 26 OFFSET $3`,args)).rows;
  return (await c.query(`SELECT o.id,o.number,o.state,o.priority,o.title,o.location,o.details,o.version,o.due::text,o.created_at,
    o.technician=$4 AS mine,t.display_name AS assigned,k.reference,o.plan_id AS plan,
    CASE WHEN $3 THEN b.state END AS bill FROM facility_orders o
    LEFT JOIN auth_profiles t ON t.institution_id=$1 AND t.id=o.technician
    LEFT JOIN facility_contracts k ON k.institution_id=$1 AND k.campus_id=$2 AND k.id=o.contract_id
    LEFT JOIN expense_bills b ON b.institution_id=$1 AND b.campus_id=$2 AND b.id=o.bill_id
    WHERE `+orderScope+` AND ($7='' OR o.state=$7) AND (o.title ILIKE $6 OR o.location ILIKE $6 OR o.number::text ILIKE $6)
    ORDER BY (o.state IN ('Closed','Cancelled')), (o.priority='Urgent') DESC,o.due NULLS FIRST,o.created_at DESC,o.id
    LIMIT 26 OFFSET $5`,[...keys(s),manage,actor,p.page*25,'%'+p.q+'%',p.state])).rows;
}

export async function syncAsset(c:Client,s:Store,tag:string,due:string|null,frequency:number){
  const r=await c.query(`UPDATE asset_register SET version=version+1,service_due=$4,frequency=$5 WHERE `+where+
    ' AND tag=$3 RETURNING version',[...keys(s),tag,due,due?frequency:null]);
  if(!r.rowCount)throw new SetupConflict('Linked asset unavailable.');
  return r.rows[0].version;
}
export async function pending(demo:string,c:Client=db){
  return (await c.query(`WITH candidates AS (
    SELECT institution_id,campus_id FROM facility_plans WHERE active AND due<=(now() AT TIME ZONE 'Asia/Kolkata')::date+7
    UNION SELECT institution_id,campus_id FROM facility_contracts WHERE expires BETWEEN (now() AT TIME ZONE 'Asia/Kolkata')::date-1 AND (now() AT TIME ZONE 'Asia/Kolkata')::date+30
    UNION SELECT institution_id,campus_id FROM facility_orders WHERE state IN ('Assigned','In progress') AND due<=(now() AT TIME ZONE 'Asia/Kolkata')::date+7
  ) SELECT d.institution_id AS "institutionId",d.campus_id AS "campusId" FROM candidates d
    JOIN campuses cp ON cp.institution_id=d.institution_id AND cp.id=d.campus_id AND cp.is_active
    JOIN institutions i ON i.id=d.institution_id AND i.is_active AND i.launch_state NOT IN ('ARCHIVED','SUSPENDED')
    LEFT JOIN facility_scans f ON f.institution_id=d.institution_id AND f.campus_id=d.campus_id
    WHERE i.code<>$1 AND (f.checked_at IS NULL OR f.checked_at<now()-interval '1 hour')
    ORDER BY f.checked_at NULLS FIRST,d.institution_id,d.campus_id LIMIT 50`,[demo])).rows;
}
export async function stamp(c:Client,s:Store){
  await c.query(`INSERT INTO facility_scans(institution_id,campus_id) VALUES($1,$2)
    ON CONFLICT(institution_id,campus_id) DO UPDATE SET checked_at=now()`,keys(s));
}
export async function rescan(c:Client,s:Store){
  await c.query('DELETE FROM facility_scans WHERE '+where,keys(s));
}
export async function remind(c:Client,s:Store,day:string){
  return (await c.query(`WITH candidates AS (
    SELECT o.id,o.technician AS recipient,
      CASE WHEN o.due<$3::date THEN 'Overdue' WHEN o.due=$3::date THEN 'Due today' ELSE 'Upcoming' END AS stage
    FROM facility_orders o WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.state IN ('Assigned','In progress')
      AND o.due<=$3::date+7
    UNION SELECT o.id,o.manager,'Escalation' FROM facility_orders o WHERE o.institution_id=$1 AND o.campus_id=$2
      AND o.state IN ('Assigned','In progress') AND o.due<$3
    UNION SELECT id,creator,CASE WHEN expires<$3 THEN 'AMC expired' WHEN expires<=$3::date+7 THEN 'AMC week' ELSE 'AMC month' END
      FROM facility_contracts WHERE institution_id=$1 AND campus_id=$2 AND expires BETWEEN $3::date-1 AND $3::date+30
  ), eligible AS (
    SELECT d.*,a.id AS account FROM candidates d JOIN auth_profiles p ON p.id=d.recipient AND p.institution_id=$1
      AND p.is_active AND (p.campus_id IS NULL OR p.campus_id=$2)
    JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active AND pr.is_primary
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code NOT IN ('VENDOR','PARENT','STUDENT')
    WHERE EXISTS(SELECT FROM notification_catalog WHERE notification_code='FACILITIES_UPDATE' AND is_active AND default_enabled)
    AND NOT EXISTS(SELECT FROM institution_notification_policies n WHERE institution_id=$1 AND notification_code='FACILITIES_UPDATE'
      AND n.role_code IN ('*',r.role_code) AND n.is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM notification_role_policy_defaults n WHERE notification_code='FACILITIES_UPDATE'
      AND n.role_code IN ('*',r.role_code) AND n.is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=a.id AND profile_id=p.id
      AND notification_code='FACILITIES_UPDATE' AND NOT is_enabled AND NOT notification_required('FACILITIES_UPDATE',r.role_code,$1))
  ), claimed AS (
    INSERT INTO facility_reminders(institution_id,campus_id,subject,stage,recipient)
    SELECT $1,$2,id,stage,recipient FROM eligible ON CONFLICT DO NOTHING RETURNING subject,stage,recipient
  ) INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
    SELECT DISTINCT $1::uuid,$2::uuid,e.recipient,e.account,'FACILITIES_UPDATE','Facilities reminder',
      e.stage||': open Facilities to review your work.','facilities.html',
      '{"notificationCode":"FACILITIES_UPDATE","deep_link":"facilities.html"}'::jsonb,'["PUSH","IN_APP"]'::jsonb,'PENDING','NORMAL'
      FROM eligible e JOIN claimed x ON x.subject=e.id AND x.recipient=e.recipient AND x.stage=e.stage`,
      [...keys(s),day])).rowCount;
}
export async function generate(c:Client,s:Store,today:string){
  return (await c.query(`INSERT INTO facility_orders(institution_id,campus_id,title,location,details,priority,creator,
    technician,manager,due,plan_id,contract_id,state)
    SELECT $1,$2,p.title,p.location,concat('Preventive maintenance ',p.tag),'Normal',p.creator,p.technician,p.creator,
      p.due,p.id,CASE WHEN p.due BETWEEN k.starts AND k.expires THEN p.contract_id END,'Assigned'
    FROM facility_plans p LEFT JOIN facility_contracts k ON k.institution_id=$1 AND k.campus_id=$2 AND k.id=p.contract_id
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.active AND p.due<=$3::date+7
    ON CONFLICT DO NOTHING RETURNING id,creator`,[...keys(s),today])).rows;
}
