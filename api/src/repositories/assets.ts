import type {Client} from './people-import.js';
import type {Store} from './procurement.js';
import type {Registration,Observation} from '../services/assets.js';
import {SetupConflict} from './onboarding.js';

const keys=(s:Store)=>[s.institutionId,s.campusId];
const where='institution_id=$1 AND campus_id=$2';
export async function register(c:Client,s:Store,actor:string,p:Registration,ref?:string){
  await c.query(`INSERT INTO asset_register(institution_id,campus_id,tag,name,category,location,serial,sku,ref,
    started,cost,salvage,life,warranty,service_due,frequency,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [...keys(s),p.tag,p.name,p.category,p.location,p.serial,p.sku,ref,p.started,p.cost,p.salvage,p.life,p.warranty,p.due,p.frequency,actor]);
}
export async function event(c:Client,s:Store,actor:string,tag:string,version:number,kind:string,details:object){
  await c.query(`INSERT INTO asset_events(institution_id,campus_id,tag,version,kind,details,actor)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[...keys(s),tag,version,kind,JSON.stringify(details),actor]);
}
export async function history(c:Client,s:Store,tag:string,page:number){
  return (await c.query(`SELECT kind,details,created_at,version FROM asset_events WHERE `+where+` AND tag=$3
    ORDER BY version DESC LIMIT 26 OFFSET $4`,[...keys(s),tag,page*25])).rows;
}
export async function employee(c:Client,s:Store,code:string){
  const rows=(await c.query(`SELECT st.id,st.full_name AS name FROM staff st
    WHERE st.institution_id=$1 AND st.primary_campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    AND lower(st.staff_unique_id)=lower($3) AND EXISTS(SELECT FROM staff_employment e WHERE e.staff_id=st.id
      AND e.employment_status='ACTIVE' AND (e.exit_date IS NULL OR e.exit_date>=(now() AT TIME ZONE 'Asia/Kolkata')::date))
    LIMIT 2`,[...keys(s),code])).rows;
  if(rows.length!==1)throw new SetupConflict('Enter an active staff ID from this campus.');
  return rows[0];
}
export async function update(c:Client,s:Store,tag:string,version:number,
  change:{location:string;holder:string|null}|{due:string|null;frequency:number|null}){
  const custody='location' in change;
  if(!custody&&(await c.query('SELECT FROM facility_plans WHERE '+where+' AND tag=$3 AND active',
    [...keys(s),tag])).rowCount)throw new SetupConflict('Manage this asset schedule in Facilities.');
  const r=await c.query('UPDATE asset_register SET version=version+1,'+
    (custody?'location=$5,custodian=$6':'service_due=$5,frequency=$6')+
    ' WHERE '+where+' AND tag=$3 AND version=$4',
    [...keys(s),tag,version,...(custody?[change.location,change.holder]:[change.due,change.frequency])]);
  if(!r.rowCount)throw new SetupConflict('Asset changed or unavailable. Refresh before editing.');
}
export async function read(c:Client,s:Store,day:string,filter:string,q:string,page:number){
  const args=[...keys(s),day];
  const summary=(await c.query(`SELECT count(*) AS assets,count(custodian) AS assigned,
    count(*) FILTER(WHERE service_due<=$3::date+30) AS due,
    count(*) FILTER(WHERE warranty BETWEEN $3::date AND $3::date+30) AS expiring
    FROM asset_register WHERE `+where,args)).rows[0];
  const rows=(await c.query(`SELECT a.tag,a.name,a.category,a.location,a.serial,a.sku,a.started::text,a.cost,a.salvage,a.life,
    a.warranty::text,a.service_due::text AS due,a.frequency,a.version,st.full_name AS holder,st.staff_unique_id AS employee
    FROM asset_register a LEFT JOIN staff st ON st.institution_id=$1 AND st.id=a.custodian
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND CASE $4
      WHEN 'due' THEN service_due<=$3::date+30 WHEN 'expiring' THEN warranty BETWEEN $3::date AND $3::date+30
      WHEN 'expired' THEN warranty<$3::date WHEN 'assigned' THEN custodian IS NOT NULL ELSE true END
    AND strpos(lower(concat_ws(' ',a.tag,a.name,a.serial,a.location,a.category,st.full_name,st.staff_unique_id)),lower($5))>0
    ORDER BY (a.tag=upper($5)) DESC,CASE WHEN $4='expiring' THEN warranty ELSE service_due END,a.tag LIMIT 26 OFFSET $6`,
    [...args,filter,q,page*25])).rows;
  return {summary,rows};
}
export async function start(c:Client,s:Store,actor:string,label:string,inventory:boolean){
  const id=(await c.query(`INSERT INTO asset_rounds(institution_id,campus_id,opened_by,label,inventory)
    VALUES($1,$2,$3,$4,$5) RETURNING id`,[...keys(s),actor,label,inventory])).rows[0].id;
  const result=await c.query(`INSERT INTO asset_checks(institution_id,campus_id,round_id,kind,code,name,location,expected)
    SELECT $1,$2,$3::uuid,'Asset',tag,name,location,1 FROM asset_register WHERE `+where+`
    UNION ALL SELECT $1,$2,$3,'Stock',sku,name,unit,stock FROM store_products WHERE `+where+` AND $4`,
    [...keys(s),id,inventory]);
  if(!result.rowCount)throw new SetupConflict('No registered assets or selected stock to verify.');
  return id as string;
}
export async function rounds(c:Client,s:Store,page:number,inventory:boolean){
  return (await c.query(`SELECT id,label,opened,closed,inventory FROM asset_rounds WHERE `+where+`
    AND ($3 OR NOT inventory) ORDER BY opened DESC LIMIT 26 OFFSET $4`,[...keys(s),inventory,page*25])).rows;
}
export async function round(c:Client,s:Store,id:string,inventory:boolean){
  const r=(await c.query(`SELECT id,label,opened,closed,inventory FROM asset_rounds WHERE `+where+`
    AND id=$3 AND ($4 OR NOT inventory)`,[...keys(s),id,inventory])).rows[0];
  if(!r)throw new SetupConflict('Verification round unavailable.');
  return r;
}
export async function observe(c:Client,s:Store,actor:string,p:Observation){
  const r=await c.query(`UPDATE asset_checks SET actual=$6,condition=$7,note=$8,checked_by=$9,checked_at=clock_timestamp()
    WHERE `+where+` AND round_id=$3 AND kind=$4 AND code=$5 AND checked_at IS NULL
    AND EXISTS(SELECT FROM asset_rounds WHERE `+where+` AND id=$3 AND closed IS NULL)`,
    [...keys(s),p.id,p.kind,p.code,p.actual,p.condition,p.note,actor]);
  if(!r.rowCount)throw new SetupConflict('Code unavailable, already counted or round closed.');
}
const differs="(actual IS DISTINCT FROM expected OR condition IN ('Damaged','Moved'))";
export async function report(c:Client,s:Store,id:string,q:string,page:number,exceptions:boolean){
  const args=[...keys(s),id];
  const counts=(await c.query(`SELECT count(*) AS total,count(*) FILTER(WHERE checked_at IS NULL) AS pending,
    count(*) FILTER(WHERE `+differs+`) AS exceptions FROM asset_checks WHERE `+where+' AND round_id=$3',args)).rows[0];
  const rows=(await c.query(`SELECT kind,code,name,expected,actual,location,condition,note,checked_at FROM asset_checks
    WHERE `+where+` AND round_id=$3 AND (NOT $4 OR `+differs+`) AND strpos(lower(code),lower($5))>0
    ORDER BY (code=upper($5)) DESC,checked_at IS NULL DESC,kind,code LIMIT 26 OFFSET $6`,
    [...args,exceptions,q,page*25])).rows;
  return {counts,rows};
}
export async function finish(c:Client,s:Store,actor:string,id:string){
  const result=await c.query(`UPDATE asset_rounds SET closed=now(),closed_by=$4 WHERE `+where+` AND id=$3 AND closed IS NULL
    AND NOT EXISTS(SELECT FROM asset_checks WHERE `+where+` AND round_id=$3 AND checked_at IS NULL)`,[...keys(s),id,actor]);
  if(!result.rowCount)throw new SetupConflict('Record all counts, including missing assets, before closing an open round.');
}
