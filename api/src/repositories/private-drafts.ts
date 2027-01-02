import type {Client} from './people-import.js';

export type Draft = {
  institutionId:string; profileId:string; campusId?:string; kind:'message'|'homework';
  action:'read'|'save'|'clear'; expected?:string|null; revision?:string; fields?:Record<string,string>;
};

export async function draftVersions(client:Client,institution:string,campus:string,profile:string,role:string){
  const result=await client.query(`SELECT kind,revision FROM private_school_drafts
    WHERE institution_id=$1 AND campus_id=$2 AND profile_id=$3 AND role_code=$4`,
    [institution,campus,profile,role]);
  return Object.fromEntries(result.rows.map((r:{kind:string;revision:string})=>[r.kind,r.revision]));
}

export async function privateDraft(client:Client,d:Draft & {role:string},account:string,key:string) {
  const owner=[d.institutionId,d.profileId,d.kind,d.campusId||null,d.role];
  const where='institution_id=$1 AND profile_id=$2 AND kind=$3 AND campus_id IS NOT DISTINCT FROM $4::uuid AND role_code=$5';
  if (d.action==='read') {
    const result=await client.query(`SELECT revision,pgp_sym_decrypt(content,$6)::jsonb AS fields
      FROM private_school_drafts WHERE ${where}`,[...owner,key]);
    return {ok:true,draft:result.rows[0]||null};
  }
  const result=d.action==='clear'
    ? await client.query(`DELETE FROM private_school_drafts WHERE ${where} AND revision=$6`,[...owner,d.expected])
    : d.expected
      ? await client.query(`UPDATE private_school_drafts SET revision=$6,content=pgp_sym_encrypt($7,$8),updated_at=now()
          WHERE ${where} AND revision=$9`,[...owner,d.revision,JSON.stringify(d.fields),key,d.expected])
      : await client.query(`INSERT INTO private_school_drafts(institution_id,profile_id,kind,campus_id,role_code,revision,content)
          VALUES($1,$2,$3,$4,$5,$6,pgp_sym_encrypt($7,$8)) ON CONFLICT DO NOTHING`,
          [...owner,d.revision,JSON.stringify(d.fields),key]);
  if (!result.rowCount) {
    const existing=await client.query(`SELECT revision FROM private_school_drafts WHERE ${where}`,owner);
    return {ok:d.action==='clear'?!existing.rowCount:existing.rows[0]?.revision===d.revision};
  }
  await client.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS',$5,$6,now())`,[d.institutionId,account,d.profileId,'PRIVATE_DRAFT_'+d.action.toUpperCase(),
    d.kind.toUpperCase(),JSON.stringify({campusId:d.campusId})]);
  return {ok:true};
}
