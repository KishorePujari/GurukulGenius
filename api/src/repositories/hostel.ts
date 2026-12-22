import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const scope='institution_id=$1 AND campus_id=$2';
const day="($4::date::timestamp AT TIME ZONE 'Asia/Kolkata')";
export async function wardens(c:Client,s:Scope):Promise<Array<{id:string;name:string}>>{
  return (await c.query(`SELECT DISTINCT p.id,p.display_name AS name FROM auth_profiles p
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='HOSTEL_WARDEN'
    WHERE p.institution_id=$1 AND p.is_active AND p.profile_type='STAFF'
    AND (p.campus_id=$2 OR EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=$2 AND m.is_active))
    ORDER BY name`,keys(s))).rows;
}
export async function buildings(c:Client,s:Scope,warden?:string,child?:string):Promise<Array<{id:string;name:string;warden:string|null;supervisor:string|null}>>{
  return (await c.query(`SELECT b.id,b.name,b.warden,p.display_name AS supervisor
    FROM hostel_buildings b LEFT JOIN auth_profiles p ON p.id=b.warden AND p.institution_id=$1
    WHERE b.institution_id=$1 AND b.campus_id=$2 AND ($3::uuid IS NULL OR b.warden=$3)
      AND ($4::uuid IS NULL OR EXISTS(SELECT FROM hostel_rooms r JOIN hostel_stays h ON h.room=r.id
        AND h.institution_id=$1 AND h.campus_id=$2 AND h.ended IS NULL AND h.student_id=$4
        WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.building=b.id)) ORDER BY b.name`,
    [...keys(s),warden,child])).rows;
}
export async function building(c:Client,s:Scope,name:string,warden?:string,id?:string){
  const args=[...keys(s),name,warden];
  return (id?await c.query(`UPDATE hostel_buildings SET name=$3,warden=$4 WHERE ${scope} AND id=$5 RETURNING id`,[...args,id]):
    await c.query('INSERT INTO hostel_buildings(institution_id,campus_id,name,warden) VALUES($1,$2,$3,$4) RETURNING id',args)).rows[0].id;
}
export async function rooms(c:Client,s:Scope,b:string):Promise<Array<{id:string;name:string;beds:number;maintenance:boolean}>>{
  return (await c.query(`SELECT id,name,beds,maintenance FROM hostel_rooms WHERE ${scope} AND building=$3 ORDER BY name`,[...keys(s),b])).rows;
}
export async function room(c:Client,s:Scope,b:string,name:string,beds:number){
  return (await c.query('INSERT INTO hostel_rooms(institution_id,campus_id,building,name,beds) VALUES($1,$2,$3,$4,$5) RETURNING id',
    [...keys(s),b,name,beds])).rows[0].id;
}
export async function maintenance(c:Client,s:Scope,id:string,value:boolean){
  await c.query(`UPDATE hostel_rooms SET maintenance=$4 WHERE ${scope} AND id=$3`,[...keys(s),id,value]);
}
export async function search(c:Client,s:Scope,q:string){
  return (await c.query(`SELECT st.id,st.full_name||' / '||coalesce(st.admission_number,'') AS name FROM students st
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    AND (strpos(lower(st.full_name),lower($3))>0 OR lower(st.admission_number)=lower($3))
    AND NOT EXISTS(SELECT FROM hostel_stays h WHERE h.institution_id=$1 AND h.student_id=st.id AND h.ended IS NULL)
    ORDER BY st.full_name LIMIT 30`,[...keys(s),q])).rows;
}
export async function allocate(c:Client,s:Scope,student:string,room:string,bed:number,plan:string){
  return (await c.query(`INSERT INTO hostel_stays(institution_id,campus_id,student_id,room,bed,plan)
    SELECT $1,$2,id,$4,$5,$6 FROM students WHERE ${scope} AND id=$3 AND is_active AND NOT soft_deleted RETURNING id`,
    [...keys(s),student,room,bed,plan])).rows[0]?.id;
}
export async function vacate(c:Client,s:Scope,id:string){
  await c.query(`UPDATE hostel_stays SET ended=now() WHERE ${scope} AND id=$3 AND ended IS NULL`,[...keys(s),id]);
}
export async function residents(c:Client,s:Scope,b:string,child?:string):Promise<Array<{id:string;student:string;room:string;bed:number;plan:string;name:string|null;number:string;code:string;started:Date}>>{
  return (await c.query(`SELECT h.id,h.student_id AS student,h.room,r.name AS number,h.bed,h.plan,
    st.full_name AS name,st.admission_number AS code,h.started
    FROM hostel_stays h JOIN hostel_rooms r ON r.id=h.room AND r.institution_id=$1 AND r.campus_id=$2
    LEFT JOIN students st ON st.id=h.student_id AND st.institution_id=$1 AND st.campus_id=$2
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND r.building=$3 AND h.ended IS NULL
      AND ($4::uuid IS NULL OR h.student_id=$4) ORDER BY r.name,h.bed`,[...keys(s),b,child])).rows;
}
export async function outings(c:Client,s:Scope,b:string,date:string,child?:string):Promise<Array<{id:string;stay:string;state:string;maker:string;due:Date;departure:Date;purpose:string;name:string;overdue:boolean;departed:Date|null;returned:Date|null}>>{
  return (await c.query(`SELECT o.id,o.stay,o.state,o.departure,o.due,o.purpose,o.departed,o.returned,
    o.requested_by AS maker,st.full_name AS name,o.state='Out' AND o.due<now() AS overdue
    FROM hostel_outings o JOIN hostel_stays h ON h.id=o.stay AND h.institution_id=$1 AND h.campus_id=$2
    JOIN hostel_rooms r ON r.id=h.room AND r.institution_id=$1 AND r.campus_id=$2
    LEFT JOIN students st ON st.id=h.student_id AND st.institution_id=$1 AND st.campus_id=$2
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND r.building=$3 AND ($5::uuid IS NULL OR h.student_id=$5)
      AND (o.state IN ('Pending','Approved','Out') OR o.departure>=${day} AND o.departure<${day}+interval '24 hours')
    ORDER BY overdue DESC,o.created DESC`,[...keys(s),b,date,child])).rows;
}
export async function request(c:Client,s:Scope,account:string,p:{stay:string;purpose:string;departure:string;due:string}){
  return (await c.query(`INSERT INTO hostel_outings(institution_id,campus_id,requested_by,stay,purpose,departure,due)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...keys(s),account,p.stay,p.purpose,p.departure,p.due])).rows[0].id;
}
export async function change(c:Client,s:Scope,id:string,state:string){
  await c.query(`UPDATE hostel_outings SET state=$4,departed=CASE WHEN $4='Out' THEN clock_timestamp() ELSE departed END,
    returned=CASE WHEN $4='Returned' THEN clock_timestamp() ELSE returned END WHERE ${scope} AND id=$3`,[...keys(s),id,state]);
}
export async function marks(c:Client,s:Scope,b:string,date:string,child?:string):Promise<Array<{slot:string;student:string;status:string;recorded:Date;name:string}>>{
  return (await c.query(`SELECT m.student_id AS student,m.slot,m.status,m.recorded,st.full_name AS name
    FROM hostel_marks m JOIN hostel_stays h ON h.id=m.stay AND h.institution_id=$1 AND h.campus_id=$2
    JOIN hostel_rooms r ON r.id=h.room AND r.institution_id=$1 AND r.campus_id=$2
    LEFT JOIN students st ON st.id=m.student_id AND st.institution_id=$1 AND st.campus_id=$2
    WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.day=$4
    AND (r.building=$3 OR EXISTS(SELECT FROM hostel_stays current_stay
      JOIN hostel_rooms current_room ON current_room.id=current_stay.room AND current_room.institution_id=$1 AND current_room.campus_id=$2
      WHERE current_stay.institution_id=$1 AND current_stay.campus_id=$2 AND current_stay.ended IS NULL
        AND current_stay.student_id=m.student_id AND current_room.building=$3
        AND (current_stay.started AT TIME ZONE 'Asia/Kolkata')::date=m.day))
    AND ($5::uuid IS NULL OR m.student_id=$5) ORDER BY m.recorded DESC`,[...keys(s),b,date,child])).rows;
}
export async function mark(c:Client,s:Scope,actor:string,student:string,p:{stay:string;date:string;slot:string;status:string}){
  await c.query(`INSERT INTO hostel_marks(institution_id,campus_id,actor,student_id,stay,day,slot,status)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...keys(s),actor,student,p.stay,p.date,p.slot,p.status]);
}
export async function menus(c:Client,s:Scope,b:string,date:string):Promise<Array<{slot:string;menu:string}>>{
  return (await c.query(`SELECT slot,menu FROM hostel_menus WHERE ${scope} AND building=$3 AND day=$4`,[...keys(s),b,date])).rows;
}
export async function menu(c:Client,s:Scope,b:string,p:{date:string;slot:string;menu:string}){
  await c.query(`INSERT INTO hostel_menus(institution_id,campus_id,building,day,slot,menu) VALUES($1,$2,$3,$4,$5,$6)
    ON CONFLICT(institution_id,campus_id,building,day,slot) DO UPDATE SET menu=excluded.menu`,[...keys(s),b,p.date,p.slot,p.menu]);
}
export async function logs(c:Client,s:Scope,b:string,date:string){
  return (await c.query(`SELECT l.kind,l.outcome,l.recorded,p.display_name AS author FROM hostel_logs l
    JOIN auth_profiles p ON p.id=l.actor WHERE l.institution_id=$1 AND l.campus_id=$2 AND l.building=$3
    AND l.recorded>=${day} AND l.recorded<${day}+interval '24 hours' ORDER BY l.recorded DESC`,[...keys(s),b,date])).rows;
}
export async function log(c:Client,s:Scope,b:string,actor:string,p:{kind:string;outcome:string}){
  await c.query(`INSERT INTO hostel_logs(institution_id,campus_id,building,actor,kind,outcome) VALUES($1,$2,$3,$4,$5,$6)`,
    [...keys(s),b,actor,p.kind,p.outcome]);
}
export async function audit(c:Client,s:Scope,a:Actor,action:string,details:object){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','HOSTEL',$5,now())`,[s.institutionId,a.accountId,a.profileId,'HOSTEL_'+action.toUpperCase(),
    JSON.stringify({campus:s.campusId,...details})]);
}
