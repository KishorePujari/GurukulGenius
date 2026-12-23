import type {Client} from './people-import.js';
import {db} from '../db.js';
import type {Scope} from './enrollment.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import type {Route,Vehicle,Rider,Direction,Position} from '../services/transport.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const scope='institution_id=$1 AND campus_id=$2';
export type TripScope=Scope & {profileId:string;route:string;trip:string};
export async function rotateSharing(c:Client,institution:string,previous:string,next:string){
  // Session renewal must also work during a rolling pre-migration deployment.
  if(!(await c.query("SELECT to_regclass('transport_sharing') AS available")).rows[0]?.available)return;
  await c.query(`UPDATE transport_sharing SET session_id=$3
    WHERE institution_id=$1 AND session_id=$2 AND expires_at>now()`,[institution,previous,next]);
}
export async function revokeSharing(c:Client,s:TripScope,hash:string){
  await c.query(`DELETE FROM transport_sharing WHERE institution_id=$1 AND campus_id=$2
    AND profile_id=$3 AND route_id=$4 AND trip_id=$5 AND credential_hash=$6`,
    [...keys(s),s.profileId,s.route,s.trip,hash]);
}
export async function issue(c:Client,s:TripScope,sessionHash:string,hash:string){
  await c.query('DELETE FROM transport_sharing WHERE institution_id=$1 AND expires_at<=now()',[s.institutionId]);
  return (await c.query(`INSERT INTO transport_sharing
    (session_id,institution_id,campus_id,profile_id,route_id,trip_id,credential_hash,expires_at)
    SELECT a.id,r.institution_id,r.campus_id,a.active_profile_id,r.id,t.id,$7,
      least(now()+interval '2 hours',coalesce(a.refresh_expires_at,a.expires_at))
    FROM auth_sessions a JOIN transport_routes r ON a.active_profile_id IN (r.driver,r.attendant)
    JOIN transport_trips t ON t.route_id=r.id AND t.institution_id=$1 AND t.campus_id=$2
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND a.active_profile_id=$3 AND r.id=$4 AND t.id=$5
      AND a.access_token_hash=$6 AND a.expires_at>now() AND a.revoked_at IS NULL AND r.active AND t.ended IS NULL
    ON CONFLICT(session_id) DO UPDATE SET
    (institution_id,campus_id,profile_id,route_id,trip_id,credential_hash,expires_at)=
    (excluded.institution_id,excluded.campus_id,excluded.profile_id,excluded.route_id,excluded.trip_id,
     excluded.credential_hash,excluded.expires_at)`,
    [...keys(s),s.profileId,s.route,s.trip,sessionHash,hash])).rowCount;
}
export async function sharingSession(s:TripScope,hash:string){
  return (await db.query(`SELECT a.id,a.account_id,a.active_profile_id FROM transport_sharing g
    JOIN auth_sessions a ON a.id=g.session_id AND a.active_profile_id=g.profile_id
    JOIN auth_accounts u ON u.id=a.account_id AND u.is_active AND NOT u.is_locked
    WHERE g.institution_id=$1 AND g.campus_id=$2 AND g.profile_id=$3 AND g.route_id=$4
      AND g.trip_id=$5 AND g.credential_hash=$6 AND g.expires_at>now() AND a.revoked_at IS NULL`,
    [...keys(s),s.profileId,s.route,s.trip,hash])).rows[0];
}
export async function signal(c:Client,s:Scope,trip:string,fix:boolean){
  await c.query("SELECT pg_notify('gg_transport',$1)",[[...keys(s),trip,fix?'fix':'refresh'].join(':')]);
}
export async function latest(institution:string,campus:string,trip:string){
  const result=await db.query(`SELECT position,located,ARRAY(SELECT student_id FROM transport_events
      WHERE ${scope} AND trip_id=$3 AND mark IN ('Absent','Alighted')) AS excluded
    FROM transport_trips WHERE ${scope} AND id=$3 AND ended IS NULL AND position IS NOT NULL`,
    [institution,campus,trip]);
  return result.rows[0] as {position:Position;located:Date;excluded:string[]}|undefined;
}
export async function crew(c:Client,s:Scope) {
  return (await c.query(`SELECT DISTINCT p.id,p.display_name AS name,r.role_code AS role
    FROM auth_profiles p JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.institution_id=$1 AND p.is_active AND r.role_code IN ('DRIVER','ATTENDANT')
      AND (p.campus_id=$2 OR EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=$2 AND m.is_active))
    ORDER BY name`,keys(s))).rows as {id:string;name:string;role:string}[];
}
export async function vehicles(c:Client,s:Scope) {
  return (await c.query(`SELECT id,registration,seats,documents,active FROM transport_vehicles WHERE ${scope} ORDER BY registration`,keys(s))).rows as (Vehicle&{id:string})[];
}
export async function vehicle(c:Client,s:Scope,v:Vehicle) {
  const args=[...keys(s),v.registration,v.seats,v.documents,v.active];
  const result=v.id?await c.query(`UPDATE transport_vehicles SET registration=$3,seats=$4,documents=$5,active=$6
    WHERE ${scope} AND id=$7 RETURNING id`,[...args,v.id]):
    await c.query(`INSERT INTO transport_vehicles(institution_id,campus_id,registration,seats,documents,active)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,args);
  return result.rows[0]?.id;
}
export async function route(c:Client,s:Scope,r:Route) {
  const args=[...keys(s),r.name,r.vehicle,r.driver,r.attendant,r.licence,JSON.stringify(r.stops)];
  const result=r.id?await c.query(`UPDATE transport_routes SET name=$3,vehicle=$4,driver=$5,attendant=$6,licence=$7,stops=$8
    WHERE ${scope} AND id=$9 AND active RETURNING id`,[...args,r.id]):
    await c.query(`INSERT INTO transport_routes(institution_id,campus_id,name,vehicle,driver,attendant,licence,stops)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,args);
  return result.rows[0]?.id;
}
export async function routes(c:Client,s:Scope,profile?:string,child?:string) {
  return (await c.query(`SELECT r.id,r.name,r.vehicle,r.driver,r.attendant,r.licence::text,r.stops,
      v.registration,v.seats,v.documents,v.active,t.id AS trip,t.direction,t.started,t.delay,t.position,t.located,
      d.display_name AS "driverName",a.display_name AS "attendantName",m.stop,m.direction AS usage,
      jsonb_array_length(t.roster) AS passengers,
      (SELECT count(*) FILTER (WHERE mark='Boarded')::int-count(*) FILTER (WHERE mark='Alighted')::int
        FROM transport_events WHERE institution_id=$1 AND campus_id=$2 AND trip_id=t.id) AS aboard,
      ARRAY(SELECT stop_name FROM transport_stop_events WHERE institution_id=$1 AND campus_id=$2 AND trip_id=t.id
        ORDER BY recorded) AS reached
    FROM transport_routes r JOIN transport_vehicles v ON v.id=r.vehicle AND v.institution_id=$1 AND v.campus_id=$2
    JOIN auth_profiles d ON d.id=r.driver AND d.institution_id=$1
    LEFT JOIN auth_profiles a ON a.id=r.attendant AND a.institution_id=$1
    LEFT JOIN transport_trips t ON t.route_id=r.id AND t.institution_id=$1 AND t.campus_id=$2 AND t.ended IS NULL
    LEFT JOIN transport_riders m ON m.route_id=r.id AND m.institution_id=$1 AND m.campus_id=$2 AND m.student_id=$4
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.active AND ($3::uuid IS NULL OR $3 IN (r.driver,r.attendant))
      AND ($4::uuid IS NULL OR m.student_id IS NOT NULL) ORDER BY r.name`,[...keys(s),profile,child])).rows as
    (Route&Vehicle&{id:string;trip:string|null;direction:Direction;started:string;delay:number;position:Position|null;located:string;
      driverName:string;attendantName:string;stop:string;usage:string;passengers:number;aboard:number;reached:string[]})[];
}
export async function students(c:Client,s:Scope,q:string) {
  return (await c.query(`SELECT id,full_name AS name,admission_number AS code FROM students st
    WHERE ${scope} AND is_active AND NOT soft_deleted AND strpos(lower(full_name||' '||coalesce(admission_number,'')),lower($3))>0
    AND NOT EXISTS(SELECT FROM transport_riders m WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.student_id=st.id)
    ORDER BY full_name,id LIMIT 25`,[...keys(s),q])).rows;
}
export async function riders(c:Client,s:Scope,route:string) {
  return (await c.query(`SELECT m.student_id AS id,m.stop,m.direction,st.full_name AS name,st.admission_number AS code,
      coalesce(st.is_active AND NOT st.soft_deleted,false) AS active
    FROM transport_riders m LEFT JOIN students st ON st.id=m.student_id AND st.institution_id=$1 AND st.campus_id=$2
    WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.route_id=$3 ORDER BY m.stop,st.full_name`,[...keys(s),route])).rows as Rider[];
}
export async function assign(c:Client,s:Scope,route:string,student:string,stop:string,direction:string) {
  return (await c.query(`INSERT INTO transport_riders(institution_id,campus_id,route_id,student_id,stop,direction)
    SELECT $1,$2,$3,id,$5,$6 FROM students WHERE ${scope} AND id=$4 AND is_active AND NOT soft_deleted`,
    [...keys(s),route,student,stop,direction])).rowCount;
}
export async function remove(c:Client,s:Scope,route:string,student?:string) {
  if (!student) return (await c.query(`UPDATE transport_routes SET active=false WHERE ${scope} AND id=$3`,[...keys(s),route])).rowCount;
  return (await c.query(`DELETE FROM transport_riders WHERE ${scope} AND route_id=$3 AND student_id=$4`,[...keys(s),route,student])).rowCount;
}
export async function start(c:Client,s:Scope,route:Route,dir:Direction,rows:Rider[]) {
  return (await c.query(`INSERT INTO transport_trips(institution_id,campus_id,route_id,direction,snapshot,roster)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[...keys(s),route.id,dir,route,JSON.stringify(rows)])).rows[0].id as string;
}
export async function trip(c:Client,s:Scope,id:string) {
  const row=(await c.query(`SELECT roster,snapshot,direction,started,ended,delay FROM transport_trips WHERE ${scope} AND id=$3`,
    [...keys(s),id])).rows[0];
  if (!row) return null;
  const events=(await c.query(`SELECT student_id AS student,mark,recorded FROM transport_events
    WHERE ${scope} AND trip_id=$3 ORDER BY recorded,mark DESC`,[...keys(s),id])).rows;
  return {...row,events} as {roster:Rider[];snapshot:Route;direction:Direction;started:string;ended:string;delay:number;
    events:{student:string;mark:string;recorded:string}[]};
}
export async function arrive(c:Client,s:Scope,trip:string,stop:string,actor:string) {
  await c.query(`INSERT INTO transport_stop_events(institution_id,campus_id,trip_id,stop_name,actor)
    VALUES($1,$2,$3,$4,$5)`,[...keys(s),trip,stop,actor]);
}
export async function journeys(c:Client,s:Scope,child:string,page:number) {
  return (await c.query(`SELECT t.snapshot->>'name' AS route,t.direction,e.mark,e.recorded
    FROM transport_events e JOIN transport_trips t ON t.institution_id=e.institution_id
      AND t.campus_id=e.campus_id AND t.id=e.trip_id
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.student_id=$3
    ORDER BY e.recorded DESC,e.trip_id,e.mark LIMIT 26 OFFSET $4`,[...keys(s),child,(page-1)*25])).rows;
}
export async function history(c:Client,s:Scope,page:number) {
  return (await c.query(`SELECT id,snapshot->>'name' AS name,snapshot->>'registration' AS registration,
    direction,started,ended,delay,jsonb_array_length(roster) AS count FROM transport_trips
    WHERE ${scope} ORDER BY started DESC,id LIMIT 26 OFFSET $3`,[...keys(s),(page-1)*25])).rows;
}
export async function mark(c:Client,s:Scope,id:string,student:string,mark:string,actor:string) {
  await c.query(`INSERT INTO transport_events(institution_id,campus_id,trip_id,student_id,mark,actor)
    VALUES($1,$2,$3,$4,$5,$6)`,[...keys(s),id,student,mark,actor]);
}
// Recheck assignment and trip in the write itself, without loading the campus roster.
export async function locate(c:Client,s:Scope,route:string,trip:string,profile:string,fix:Position){
  return (await c.query(`UPDATE transport_trips t SET position=$6,located=clock_timestamp()
    FROM transport_routes r WHERE t.institution_id=$1 AND t.campus_id=$2
      AND r.institution_id=$1 AND r.campus_id=$2 AND r.id=$3 AND t.route_id=r.id
      AND t.id=$4 AND t.ended IS NULL AND r.active AND $5::uuid IN (r.driver,r.attendant)`,
    [...keys(s),route,trip,profile,fix])).rowCount;
}
export async function change(c:Client,s:Scope,id:string,action:string,value?:Position|number) {
  const field=action==='finish'?'ended=now(),position=NULL,located=NULL':action==='delay'?'delay=$4':'position=$4,located=clock_timestamp()';
  return (await c.query(`UPDATE transport_trips SET ${field} WHERE ${scope} AND id=$3 AND ended IS NULL`,
    [...keys(s),id,...(value===undefined?[]:[value])])).rowCount;
}
export async function audit(c:Client,s:Scope,a:Actor,action:string,id:string,details:object) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','TRANSPORT',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'TRANSPORT_'+action.toUpperCase(),JSON.stringify({campusId:s.campusId,id,...details})]);
}
