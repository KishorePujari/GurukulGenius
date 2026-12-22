import { writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../src/db.js';
import { env } from '../src/config.js';

type RoleRow = {
  id: string;
  role_code: string;
  role_name: string;
};

type InstitutionRow = {
  id: string;
  code: string;
  name: string;
};

type CampusRow = {
  id: string;
  code: string;
  name: string;
};

function toTitle(input: string): string {
  return String(input || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(' ');
}

function aliasFromRoleCode(roleCode: string): string {
  return String(roleCode || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

async function run(): Promise<void> {
  if (env.NODE_ENV !== 'development' || (process.env.DEPLOY_ENV && process.env.DEPLOY_ENV!=='development')) {
    throw new Error('Blocked: development database only.');
  }

  const defaultPassword = String(process.env.DEV_TEST_PASSWORD || 'Admin@123');
  const mobileBase = Number(process.env.DEV_TEST_MOBILE_BASE || '9300000000');
  const institutionCode = String(process.env.DEV_TEST_INSTITUTION_CODE || '').trim();
  const campusCode = String(process.env.DEV_TEST_CAMPUS_CODE || '').trim();

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const institutionResult = institutionCode
      ? await client.query<InstitutionRow>(
          `SELECT id::text AS id, code, name
           FROM institutions
           WHERE is_active = TRUE
             AND code = $1
           LIMIT 1`,
          [institutionCode]
        )
      : await client.query<InstitutionRow>(
          `SELECT id::text AS id, code, name
           FROM institutions
           WHERE is_active = TRUE AND fixture_data
           ORDER BY created_at ASC
           LIMIT 1`
        );
    if (!institutionResult.rowCount) throw new Error('No active institution found for dev seeding.');
    const institution = institutionResult.rows[0];
    const fixture=await client.query('SELECT fixture_data FROM institutions WHERE id=$1 FOR UPDATE',[institution.id]);
    if(!fixture.rows[0]?.fixture_data) throw new Error('Use a development fixture institution.');

    const campusResult = campusCode
      ? await client.query<CampusRow>(
          `SELECT id::text AS id, code, name
           FROM campuses
           WHERE institution_id = $1::uuid
             AND is_active = TRUE
             AND code = $2
           LIMIT 1`,
          [institution.id, campusCode]
        )
      : await client.query<CampusRow>(
          `SELECT id::text AS id, code, name
           FROM campuses
           WHERE institution_id = $1::uuid
             AND is_active = TRUE
           ORDER BY created_at ASC
           LIMIT 1`,
          [institution.id]
        );
    if (!campusResult.rowCount) throw new Error(`No active campus found in institution ${institution.code}.`);
    const campus = campusResult.rows[0];

    const roleResult = await client.query<RoleRow>(
      `SELECT id::text AS id, role_code, role_name
       FROM roles
       WHERE is_active = TRUE
       ORDER BY role_code ASC`
    );
    if (!roleResult.rowCount) throw new Error('No active roles found.');

    const users: Array<{
      alias: string;
      roleCode: string;
      roleName: string;
      mobile: string;
      password: string;
      displayName: string;
      institutionCode: string;
      campusCode: string;
    }> = [];

    for (let i = 0; i < roleResult.rows.length; i += 1) {
      const role = roleResult.rows[i];
      const alias = aliasFromRoleCode(role.role_code);
      const mobile = String(mobileBase + i);
      const displayName = `${toTitle(role.role_code)} Test`;

      const accountResult = await client.query<{ id: string }>(
        `INSERT INTO auth_accounts
          (mobile, password_hash, is_mobile_verified, is_locked, failed_attempts, is_active, created_at, updated_at)
         VALUES
          ($1, crypt($2, gen_salt('bf')), TRUE, FALSE, 0, TRUE, NOW(), NOW())
         ON CONFLICT (mobile)
         DO UPDATE SET
           password_hash = crypt($2, gen_salt('bf')),
           is_mobile_verified = TRUE,
           is_locked = FALSE,
           failed_attempts = 0,
           is_active = TRUE,
           updated_at = NOW()
         RETURNING id::text AS id`,
        [mobile, defaultPassword]
      );
      const accountId = accountResult.rows[0].id;

      const existingProfile = await client.query<{ id: string }>(
        `SELECT id::text AS id
         FROM auth_profiles
         WHERE account_id = $1::uuid
           AND institution_id = $2::uuid
         ORDER BY created_at ASC
         LIMIT 1`,
        [accountId, institution.id]
      );

      let profileId = '';
      if (existingProfile.rowCount) {
        profileId = existingProfile.rows[0].id;
        await client.query(
          `UPDATE auth_profiles
           SET display_name = $2,
               campus_id = $3::uuid,
               is_active = TRUE,
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [profileId, displayName, campus.id]
        );
      } else {
        const profileResult = await client.query<{ id: string }>(
          `INSERT INTO auth_profiles
            (account_id, institution_id, campus_id, display_name, profile_type, is_default, is_active, created_at, updated_at)
           VALUES
            ($1::uuid, $2::uuid, $3::uuid, $4, 'SYSTEM', TRUE, TRUE, NOW(), NOW())
           RETURNING id::text AS id`,
          [accountId, institution.id, campus.id, displayName]
        );
        profileId = profileResult.rows[0].id;
      }

      await client.query(
        `UPDATE auth_profile_roles
         SET is_active = FALSE,
             is_primary = FALSE,
             updated_at = NOW()
         WHERE profile_id = $1::uuid`,
        [profileId]
      );

      await client.query(
        `INSERT INTO auth_profile_roles
          (profile_id, role_id, is_primary, is_active, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, TRUE, TRUE, NOW(), NOW())
         ON CONFLICT (profile_id, role_id)
         DO UPDATE SET
           is_primary = TRUE,
           is_active = TRUE,
           updated_at = NOW()`,
        [profileId, role.id]
      );

      users.push({
        alias,
        roleCode: role.role_code,
        roleName: role.role_name,
        mobile,
        password: defaultPassword,
        displayName,
        institutionCode: institution.code,
        campusCode: campus.code
      });
    }

    await client.query('COMMIT');

    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const outPath = path.join(projectRoot, 'web', 'dev_test_users.js');
    const outContent =
      '(function () {\n' +
      '  window.GG_DEV_TEST_USERS = ' +
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          institution: {
            code: institution.code,
            name: institution.name,
            campusCode: campus.code,
            campusName: campus.name
          },
          defaultPassword,
          users
        },
        null,
        2
      ) +
      ';\n' +
      '})();\n';
    await writeFile(outPath, outContent, 'utf8');

    console.log(`Seeded ${users.length} role test users in ${institution.code}/${campus.code}.`);
    console.table(
      users.map((row) => ({
        alias: row.alias,
        role: row.roleCode,
        mobile: row.mobile,
        password: row.password
      }))
    );
    console.log(`Generated helper data: ${outPath}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await db.end();
  }
}

run().catch((error) => {
  console.error('[seed-dev-role-users] failed:', error);
  process.exit(1);
});
