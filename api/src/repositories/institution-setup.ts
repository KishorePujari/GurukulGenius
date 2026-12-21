import type { db } from '../db.js';
import type { InitialSetup } from '../services/institution-setup.js';

type Query = Pick<typeof db, 'query'>;

export async function createInitialSetup(client: Query, institutionId: string,
  actor: {accountId: string; profileId: string}, setup: InitialSetup) {
  const campus = await client.query(
    'INSERT INTO campuses(institution_id,code,name,is_active) VALUES ($1,$2,$3,true) RETURNING id',
    [institutionId, setup.campusCode, setup.campusName]);
  const year = await client.query(`INSERT INTO institution_academic_years
    (institution_id,year_code,display_name,start_date,end_date,is_current,is_active,created_by,updated_by)
    VALUES ($1,$2,$2,$3,$4,true,true,$5,$5) RETURNING id`,
    [institutionId, setup.yearCode, setup.startDate, setup.endDate, actor.accountId]);
  const result = {campusId: campus.rows[0].id, academicYearId: year.rows[0].id};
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
