import type { db } from '../db.js';
import type { InitialSetup } from '../services/institution-setup.js';

type Query = Pick<typeof db, 'query'>;

type Actor = {accountId:string; profileId:string};

// All year mutations hold the institution lock until their caller commits.
export async function chooseCurrentYear(client:Query,institutionId:string,actor:Actor,target?:string) {
  await client.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[institutionId]);
  const result=await client.query(`SELECT id,is_current FROM institution_academic_years
    WHERE institution_id=$1 AND is_active AND ($2::uuid IS NULL OR id=$2)
    ORDER BY is_current DESC,start_date DESC NULLS LAST,year_code DESC LIMIT 1 FOR UPDATE`,
    [institutionId,target||null]);
  const selected=result.rows[0];
  if(!selected)return !target;
  if(selected.is_current)return true;
  // Clear first: the partial unique index is checked on each updated row.
  await client.query(`UPDATE institution_academic_years SET is_current=false,updated_at=now(),updated_by=$2
    WHERE institution_id=$1 AND is_current`,[institutionId,actor.accountId]);
  await client.query(`UPDATE institution_academic_years SET is_current=true,updated_at=now(),updated_by=$3
    WHERE institution_id=$1 AND id=$2 AND is_active`,[institutionId,selected.id,actor.accountId]);
  await logYear(client,institutionId,actor,selected.id,'ACADEMIC_YEAR_CURRENT');
  return true;
}

async function logYear(client:Query,institutionId:string,actor:Actor,academicYearId:string,event:string){
  await client.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,$4,'SUCCESS','INSTITUTION_MANAGEMENT',$5,now())`,
    [institutionId,actor.accountId,actor.profileId,event,JSON.stringify({academicYearId})]);
}

export async function saveYear(client:Query,institutionId:string,actor:Actor,year:{
  academicYearId?:string;yearCode:string;displayName?:string;startDate:string|null;endDate:string|null;
  isActive?:boolean;isCurrent?:boolean;
}){
  await client.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[institutionId]);
  const args=[institutionId,year.yearCode,year.displayName||year.yearCode,year.startDate,year.endDate,
    year.isActive!==false,actor.accountId];
  const result=year.academicYearId
    ? await client.query(`UPDATE institution_academic_years
        SET year_code=$2,display_name=$3,start_date=$4,end_date=$5,is_active=$6,
          is_current=is_current AND $6,updated_by=$7,updated_at=now()
        WHERE institution_id=$1 AND id=$8 RETURNING id`,[...args,year.academicYearId])
    : await client.query(`INSERT INTO institution_academic_years
        (institution_id,year_code,display_name,start_date,end_date,is_current,is_active,created_by,updated_by)
        VALUES ($1,$2,$3,$4,$5,false,$6,$7,$7) RETURNING id`,args);
  const id=result.rows[0]?.id;
  if(!id)return null;
  await logYear(client,institutionId,actor,id,year.academicYearId?'ACADEMIC_YEAR_UPDATED':'ACADEMIC_YEAR_CREATED');
  await chooseCurrentYear(client,institutionId,actor,year.isCurrent&&year.isActive!==false?id:undefined);
  return String(id);
}

export async function createInitialSetup(client: Query, institutionId: string,
  actor: {accountId: string; profileId: string}, setup: InitialSetup) {
  const campus = await client.query(
    'INSERT INTO campuses(institution_id,code,name,is_active) VALUES ($1,$2,$3,true) RETURNING id',
    [institutionId, setup.campusCode, setup.campusName]);
  const academicYearId=await saveYear(client,institutionId,actor,{...setup,isCurrent:true});
  if(!academicYearId)throw new Error('Unable to create academic year');
  const result = {campusId: campus.rows[0].id, academicYearId};
  await client.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,'INITIAL_SETUP_CREATED','SUCCESS','INSTITUTION_MANAGEMENT',$4,now())`,
    [institutionId, actor.accountId, actor.profileId, JSON.stringify(result)]);
  return result;
}

export type SetupChecks = { campus: boolean; academicYear: boolean; admin: boolean };

// IDs come from the authorized page of institutions, never from a client-supplied list.
export async function readSetupChecks(client: Query, ids: string[]) {
  const checks = new Map<string, SetupChecks>();
  if (!ids.length) return checks;
  const result = await client.query(`SELECT i.id,
    EXISTS (SELECT 1 FROM campuses c WHERE c.institution_id=i.id AND c.is_active) AS campus,
    EXISTS (SELECT 1 FROM institution_academic_years y
      WHERE y.institution_id=i.id AND y.is_active AND y.is_current) AS current_year,
    EXISTS (SELECT 1 FROM auth_profiles p
      JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
      JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
      JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN')
      WHERE p.institution_id=i.id AND p.is_active) AS admin
    FROM institutions i WHERE i.id=ANY($1::uuid[])`, [ids]);
  for (const row of result.rows) {
    checks.set(row.id, {campus:row.campus, academicYear:row.current_year, admin:row.admin});
  }
  return checks;
}
