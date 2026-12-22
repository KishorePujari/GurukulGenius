import {randomUUID} from 'node:crypto';
import type {Client} from './people-import.js';
import type {Store} from './procurement.js';
import type {Scope} from './timetable.js';
import {SetupConflict} from './onboarding.js';

type Change={sku:string;delta:number;damaged?:number};
export async function record(c:Client,s:Store,profile:string,operation:string,reason:string,changes:Change[],reference?:string){
  const ref=reference||'OP-'+randomUUID().toUpperCase();
  const args=[s.institutionId,s.campusId,ref];
  await c.query(`INSERT INTO store_movements(institution_id,campus_id,ref,operation,purpose,created_by)
    VALUES($1,$2,$3,$4,$5,$6)`,[...args,operation,reason,profile]);
  for(const {sku,delta,damaged=0} of changes){
    const r=await c.query(`UPDATE store_products SET stock=stock+$4,damaged=damaged+$5
      WHERE institution_id=$1 AND campus_id=$2 AND sku=$3 AND stock+$4>=0 AND damaged+$5>=0`,
      [s.institutionId,s.campusId,sku,delta,damaged]);
    if(!r.rowCount)throw new SetupConflict('Insufficient available or quarantined units for '+sku);
    await c.query(`INSERT INTO store_inventory_transactions(institution_id,campus_id,ref,sku,delta,price,quarantine_delta)
      VALUES($1,$2,$3,$4,$5,0,$6)`,[...args,sku,delta,damaged]);
  }
  return ref;
}
export async function destinations(c:Client,s:Store){
  return (await c.query(`SELECT id,name FROM campuses WHERE institution_id=$1 AND id<>$2 AND is_active ORDER BY name`,
    [s.institutionId,s.campusId])).rows;
}
export async function dispatch(c:Client,s:Store,profile:string,p:{destination:string;sku:string;quantity:number;reason:string;ref:string}){
  const args=[s.institutionId,s.campusId,p.destination,p.sku];
  const match=await c.query(`SELECT FROM store_products a JOIN store_products b ON b.institution_id=$1 AND b.campus_id=$3
    AND b.sku=a.sku AND lower(b.unit)=lower(a.unit) AND lower(b.name)=lower(a.name)
    JOIN campuses cp ON cp.institution_id=$1 AND cp.id=b.campus_id AND cp.is_active
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND a.sku=$4 AND a.campus_id<>b.campus_id`,args);
  if(!match.rowCount)throw new SetupConflict('Choose another active campus with the same SKU, product name and unit.');
  await record(c,s,profile,'Dispatched',p.reason,[{sku:p.sku,delta:-p.quantity}],p.ref);
  await c.query(`INSERT INTO store_transfers(institution_id,source_id,destination_id,sku,ref,quantity)
    VALUES($1,$2,$3,$4,$5,$6)`,[...args,p.ref,p.quantity]);
}
export async function resolve(c:Client,s:Store,profile:string,ref:string,accept:boolean){
  const r=(await c.query(`UPDATE store_transfers SET state=$4,resolved_by=$5,resolved_at=now()
    WHERE institution_id=$1 AND ref=$3 AND state='Transit' AND `+(accept?'destination_id':'source_id')+`=$2
    RETURNING sku,quantity`,[s.institutionId,s.campusId,ref,accept?'Received':'Cancelled',profile])).rows[0];
  if(!r)throw new SetupConflict('Transfer is not pending at this campus.');
  await record(c,s,profile,accept?'Transfer received':'Dispatch cancelled',ref,[{sku:r.sku,delta:r.quantity}]);
}
export async function transfers(c:Client,s:Store,page:number,q:string){
  return (await c.query(`SELECT t.ref,t.sku,t.quantity,t.state,t.sent_at AS created_at,t.destination_id=$2 AS incoming,
    a.name AS source,b.name AS destination FROM store_transfers t
    JOIN campuses a ON a.institution_id=$1 AND a.id=t.source_id JOIN campuses b ON b.institution_id=$1 AND b.id=t.destination_id
    WHERE t.institution_id=$1 AND (t.source_id=$2 OR t.destination_id=$2) AND
    (t.ref ILIKE $4 OR t.sku ILIKE $4) ORDER BY (t.state='Transit') DESC,t.sent_at DESC,t.ref LIMIT 26 OFFSET $3`,
    [s.institutionId,s.campusId,page*25,'%'+q+'%'])).rows;
}
const eligible=`SELECT p.id,p.display_name AS name FROM auth_profiles p
  JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
  JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active AND pr.is_primary
  JOIN roles r ON r.id=pr.role_id AND r.role_code='VENDOR' AND r.is_active
  WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.is_active AND p.profile_type='STAFF'
  AND NOT EXISTS(SELECT FROM auth_profile_roles other WHERE other.profile_id=p.id AND other.is_active AND other.role_id<>r.id)`;
export async function vendors(c:Client,s:Store){
  return (await c.query(eligible+' ORDER BY p.display_name,p.id',[s.institutionId,s.campusId])).rows;
}
export async function assigned(c:Client,s:Scope,profile:string){
  return (await c.query(`SELECT g.kit_id FROM store_vendor_grants g JOIN (`+eligible+`) v ON v.id=g.vendor_id
    WHERE g.institution_id=$1 AND g.campus_id=$2 AND g.year_id=$3 AND g.vendor_id=$4`,
    [s.institutionId,s.campusId,s.yearId,profile])).rows.map((x:{kit_id:string})=>x.kit_id) as string[];
}
export async function grant(c:Client,s:Scope,profile:string,kit:string,vendor:string|null){
  const args=[s.institutionId,s.campusId,s.yearId,kit];
  if(vendor){
    const r=await c.query(`INSERT INTO store_vendor_grants(institution_id,campus_id,year_id,kit_id,vendor_id,assigned_by)
      SELECT $1,$2,$3,$4,v.id,$6 FROM (`+eligible+`) v WHERE v.id=$5 AND EXISTS
      (SELECT FROM store_kits WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND id=$4)
      ON CONFLICT(institution_id,campus_id,year_id,kit_id) DO UPDATE SET vendor_id=excluded.vendor_id,
      assigned_by=excluded.assigned_by,assigned_at=now()`,[...args,vendor,profile]);
    if(!r.rowCount)throw new SetupConflict('Select a dedicated campus vendor and valid kit.');
  }else await c.query(`DELETE FROM store_vendor_grants WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND kit_id=$4`,args);
}
