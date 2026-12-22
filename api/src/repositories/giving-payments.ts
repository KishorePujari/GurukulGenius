import {db} from '../db.js';
import {lock,type Scope} from './enrollment.js';
import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import {audit} from './giving.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

type Route={merchant:string;mode:string;fingerprint:string};
export type Intent=Scope & Route & {id:string;pledge:string;amount:string;provider:string|null;created:Date;status:string;actor:string;account:string};
const columns=`id,institution_id AS "institutionId",campus_id AS "campusId",pledge,amount,merchant,
  merchant_key AS fingerprint,mode,provider,status,created_at AS created,actor,account`;
const ownership=`FROM giving_pledges p JOIN giving_donors d ON d.id=p.donor AND d.institution_id=$1 AND d.campus_id=$2
 WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.campaign=$3 AND p.id=$4 AND ($5::uuid IS NULL OR d.account=$5)`;

export async function receipt(c:Client,s:Scope,id:string,pledge:string,owner:string|null){
  return (await c.query(`SELECT 'GIV-'||number AS number,day::text,school,campus,donor,campaign,kind,amount,method,reference,posted,
    (SELECT logo_url FROM institutions WHERE id=$1) AS logo,
    (SELECT day::text FROM giving_controls WHERE institution_id=$1 AND campus_id=$2 AND pledge=$4 AND state='Processed') AS refunded
    FROM giving_receipts WHERE institution_id=$1 AND campus_id=$2 AND pledge IN (SELECT p.id `.concat(ownership,')'),
    [s.institutionId,s.campusId,id,pledge,owner])).rows[0];
}

// Caller holds the institution lock; never use an amount supplied by the browser.
export async function reserve(c:Client,s:Scope,id:string,pledge:string,owner:string|null,a:TenantAccessProfile,route?:Route):Promise<Intent|undefined>{
  const keys=[s.institutionId,s.campusId,id,pledge,owner];
  const current=(await c.query(`SELECT `.concat(columns,` FROM giving_payments WHERE institution_id=$1 AND campus_id=$2
    AND pledge IN (SELECT p.id `,ownership,`) AND status IN ('Pending','Review')`),keys)).rows[0];
  if(current||!route)return current;
  return (await c.query(`INSERT INTO giving_payments(institution_id,campus_id,pledge,amount,merchant,merchant_key,mode,actor,account)
    SELECT $1,$2,p.id,p.amount,$6,$7,$8,$9,$10 `.concat(ownership,` AND p.state='Pledged' AND p.amount>=100 RETURNING `,columns),
    [...keys,route.merchant,route.fingerprint,route.mode,a.profileId,a.accountId])).rows[0];
}

export async function apply(c:Client,p:Intent,provider:string|null,status:string,payment?:string){
  await lock(c,p);
  const keys=[p.institutionId,p.campusId,p.id];
  const row=(await c.query(`SELECT `.concat(columns,` FROM giving_payments WHERE institution_id=$1 AND campus_id=$2 AND id=$3 FOR UPDATE`),keys)).rows[0];
  if(!row||row.amount!==p.amount||row.fingerprint!==p.fingerprint||row.mode!==p.mode||row.pledge!==p.pledge)
    throw new SetupConflict('Payment changed.');
  if(row.status!=='Pending')return row.status;
  if(row.provider&&provider!==row.provider)throw new SetupConflict('Payment link changed.');
  if(status==='Paid'){
    if(!provider||!payment||row.mode!=='live')throw new SetupConflict('Unverified payment.');
    const changed=await c.query(`UPDATE giving_pledges SET state='Received',received_at=now(),method='Razorpay',reference=$4
      WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Pledged' AND amount=$5`,
      [p.institutionId,p.campusId,row.pledge,payment,row.amount]);
    if(!changed.rowCount)throw new SetupConflict('Pledge changed.');
  }
  await c.query(`UPDATE giving_payments SET provider=$4,status=$5,gateway_payment=$6,updated_at=now()
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys,provider,status,payment]);
  if(status!=='Pending')await audit(c,row,{accountId:row.account,profileId:row.actor},row.id,'gateway: '+status);
  return status;
}

export async function due():Promise<Intent[]>{
  return (await db.query(`WITH batch AS (
    SELECT institution_id,id FROM giving_payments WHERE status='Pending' AND next_check<=now()
    ORDER BY next_check LIMIT 20 FOR UPDATE SKIP LOCKED)
    UPDATE giving_payments SET next_check=now()+interval '2 minutes'
    WHERE (institution_id,id) IN (SELECT institution_id,id FROM batch) RETURNING `.concat(columns))).rows;
}
