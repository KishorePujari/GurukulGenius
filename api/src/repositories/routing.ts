import { db } from '../db.js';

export type Change =
  | { code: string; region: string; enabled: boolean }
  | { code: string; institutionId: string; version: number };
type Actor = { accountId: string; profileId: string; tenantId: string };

export async function placement(institutionId: string): Promise<{code: string; enabled: boolean} | undefined> {
  const result = await db.query(`
    SELECT s.code, s.enabled FROM institutions i
    LEFT JOIN institution_routes r ON r.institution_id=i.id
    JOIN routing_servers s ON s.code=coalesce(r.server_code,'LOCAL')
    WHERE i.id=$1 AND i.is_active`, [institutionId]);
  return result.rows[0];
}

export async function registry() {
  const [servers, schools] = await Promise.all([
    db.query('SELECT code, region, enabled FROM routing_servers ORDER BY code'),
    db.query(`SELECT i.id, i.name, i.code AS school, coalesce(r.server_code,'LOCAL') AS code,
      coalesce(r.version,0) AS version FROM institutions i
      LEFT JOIN institution_routes r ON r.institution_id=i.id WHERE i.is_active ORDER BY i.name, i.code`)
  ]);
  return { servers: servers.rows, schools: schools.rows };
}

export async function saveRouting(actor: Actor, change: Change) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const assignment = 'institutionId' in change;
    const institution = assignment ? change.institutionId : actor.tenantId;
    const target = await client.query('SELECT * FROM routing_servers WHERE code=$1 FOR UPDATE', [change.code]);
    let previous = target.rows[0];
    if (assignment) {
      const school = await client.query('SELECT id FROM institutions WHERE id=$1 AND is_active FOR UPDATE', [institution]);
      previous = (await client.query('SELECT * FROM institution_routes WHERE institution_id=$1', [institution])).rows[0];
      if (!school.rowCount || !target.rows[0]?.enabled || change.version !== (previous?.version ?? 0)) {
        await client.query('ROLLBACK');
        return false;
      }
      await client.query(`INSERT INTO institution_routes(institution_id,server_code) VALUES ($1,$2)
        ON CONFLICT(institution_id) DO UPDATE SET server_code=excluded.server_code,
        version=institution_routes.version+1, updated_at=now()`, [institution, change.code]);
    } else {
      if (!change.enabled && (await client.query('SELECT 1 FROM institution_routes WHERE server_code=$1 LIMIT 1', [change.code])).rowCount) {
        await client.query('ROLLBACK');
        return false;
      }
      await client.query(`INSERT INTO routing_servers(code,region,enabled) VALUES ($1,$2,$3)
        ON CONFLICT(code) DO UPDATE SET region=excluded.region,enabled=excluded.enabled,updated_at=now()`,
        [change.code, change.region, change.enabled]);
    }
    await client.query(`INSERT INTO audit_logs
      (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
      VALUES ($1,$2,$3,$4,'SUCCESS','PLATFORM_SETTINGS',$5,now())`,
      [institution, actor.accountId, actor.profileId, assignment ? 'INSTITUTION_ROUTE_CHANGED' : 'ROUTING_SERVER_CHANGED',
        JSON.stringify({previous: previous ?? null, change})]);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
