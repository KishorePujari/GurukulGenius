#!/usr/bin/env node
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
if(!process.env.RELEASE_FIXTURE){
  dotenv.config({ path: path.join(ROOT, '.env') });
  dotenv.config({ path: path.join(ROOT, '.env.local'), override: true });
}
const { env } = await import(path.join(ROOT, 'dist', 'config.js')).catch(() => ({ env: null }));

function toCodeSet(rows, key) {
  const out = new Set();
  rows.forEach((row) => {
    const value = String(row?.[key] || '').trim().toUpperCase();
    if (value) out.add(value);
  });
  return out;
}

function formatCodes(codes) {
  return Array.from(codes).sort((a, b) => a.localeCompare(b)).join(', ');
}

function diff(a, b) {
  const out = new Set();
  a.forEach((x) => {
    if (!b.has(x)) out.add(x);
  });
  return out;
}

async function main() {
  const databaseUrl =
    String((env && env.DATABASE_URL) || process.env.DATABASE_URL || '').trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured. Set it in api/.env before running this check.');
  }
  const client = new Client({ connectionString: databaseUrl });

  await client.connect();
  try {
    const phase2 = process.argv.includes('--preview-phase2');
    const preview = phase2 || process.argv.includes('--preview-081');
    await client.query(preview ? 'BEGIN' : 'BEGIN READ ONLY');
    if (preview) {
      const files = ['081_isolate_feature_permissions.sql'];
      if (phase2) files.push('082_separate_module_bindings.sql');
      for (const file of files) {
        const migration = await readFile(path.join(ROOT, 'sql/migrations', file), 'utf8');
        await client.query(migration);
        const repeat = await client.query(migration);
        if (repeat.some(result => result.rowCount)) {
          throw new Error(file + ' was not idempotent');
        }
      }
    }
    const catalogRows = await client.query(`
      SELECT feature_code
      FROM product_capabilities
      WHERE is_active = TRUE
    `);
    const featureFlagRows = await client.query(`
      SELECT feature_code
      FROM feature_flags
      WHERE scope_type = 'PRODUCT'
    `);
    const mappingRows = await client.query(`
      SELECT DISTINCT pc.feature_code, p.permission_code
      FROM capability_permission_map m
      JOIN rbac_permissions p ON p.id = m.permission_id AND p.is_active
      JOIN product_capabilities pc
        ON pc.id = m.capability_id
      WHERE m.is_active = TRUE
        AND pc.is_active = TRUE
    `);
    const unmappedPermissionRows = await client.query(`
      WITH active_permissions AS (
        SELECT rp.id, rp.permission_code
        FROM rbac_permissions rp
        WHERE rp.is_active = TRUE
      ),
      mapped_permissions AS (
        SELECT DISTINCT m.permission_id
        FROM capability_permission_map m
        WHERE m.is_active = TRUE
      )
      SELECT ap.permission_code
      FROM active_permissions ap
      LEFT JOIN mapped_permissions mp
        ON mp.permission_id = ap.id
      WHERE mp.permission_id IS NULL
      ORDER BY ap.permission_code
    `);

    const catalogCodes = toCodeSet(catalogRows.rows, 'feature_code');
    const featureFlagCodes = toCodeSet(featureFlagRows.rows, 'feature_code');
    const mappingCodes = toCodeSet(mappingRows.rows, 'feature_code');
    const unmappedPermissions = toCodeSet(unmappedPermissionRows.rows, 'permission_code');

    const issues = [];
    const owners = new Map();
    for (const { feature_code, permission_code } of mappingRows.rows) {
      if (!owners.has(permission_code)) owners.set(permission_code, new Set());
      owners.get(permission_code).add(feature_code);
    }
    if (process.argv.includes('--inventory')) {
      for (const [permission, codes] of [...owners].sort()) {
        console.log(permission, formatCodes(codes));
      }
    }
    const pairs = {
      students: 'STUDENT_MANAGEMENT', homework: 'HOMEWORK', circular: 'CIRCULARS',
      noticeboard: 'DIGITAL_NOTICE_BOARD', transport: 'TRANSPORT_MANAGEMENT',
      dashboard: 'DASHBOARD', fees: 'FEES_MANAGEMENT', hr: 'STAFF_MANAGEMENT'
    };
    if (phase2 || !preview) {
      Object.assign(pairs, { academics: 'ACADEMICS_MANAGEMENT', exams: 'EXAMS_MANAGEMENT', library: 'LIBRARY_MANAGEMENT' });
      for (const [permission, codes] of owners) {
        for (const code of codes) {
          if ((code.toLowerCase().startsWith('notifications.') && permission !== code.toLowerCase() + '.manage') ||
              (code.startsWith('AUTH_LOGIN_') && permission === 'users.view') ||
              (code === 'HR_PAYROLL_MODULE' && permission === 'hr.view')) {
            issues.push(`Unexpected mapping: ${code} -> ${permission}`);
          }
        }
      }
    }
    for (const [prefix, feature] of Object.entries(pairs)) {
      for (const action of ['view', 'manage']) {
        const permission = prefix + '.' + action;
        const codes = owners.get(permission);
        if (!codes?.has(feature)) issues.push(`Missing ${feature} -> ${permission}`);
        if ((['circular', 'noticeboard', 'dashboard', 'homework'].includes(prefix) ||
            ((phase2 || !preview) && ['fees','academics','exams','library'].includes(prefix))) && codes?.size > 1) {
          issues.push(`Unexpected owners of ${permission}: ${formatCodes(codes)}`);
        }
      }
    }
    for (const permission of ['feature_flags.manage', 'capability.software.manage', 'notifications.policy.software.manage']) {
      for (const code of owners.get(permission) || []) {
        if (code.endsWith('_INTEGRATION')) issues.push(`${code} gates ${permission}`);
      }
    }
    if (!catalogCodes.size) {
      issues.push('No active capabilities found in product_capabilities.');
    }

    const missingFeatureFlags = diff(catalogCodes, featureFlagCodes);
    if (missingFeatureFlags.size) {
      issues.push(`Capabilities missing PRODUCT feature flag: ${formatCodes(missingFeatureFlags)}`);
    }

    const missingPermissionMappings = diff(catalogCodes, mappingCodes);
    if (missingPermissionMappings.size) {
      issues.push(`Capabilities missing capability_permission_map row: ${formatCodes(missingPermissionMappings)}`);
    }

    const orphanFeatureFlags = diff(featureFlagCodes, catalogCodes);
    if (orphanFeatureFlags.size) {
      issues.push(`feature_flags has PRODUCT entries not in product_capabilities: ${formatCodes(orphanFeatureFlags)}`);
    }

    if (unmappedPermissions.size) {
      issues.push(`Permissions missing capability_permission_map row: ${formatCodes(unmappedPermissions)}`);
    }

    if (issues.length) {
      console.error('[check:capability-onboarding] FAILED');
      issues.forEach((issue) => console.error(` - ${issue}`));
      process.exitCode = 1;
      return;
    }

    console.log('[check:capability-onboarding] PASS');
    console.log(` - Catalog capabilities: ${catalogCodes.size}`);
    console.log(` - PRODUCT feature flags: ${featureFlagCodes.size}`);
    console.log(` - Capability-permission mappings: ${mappingRows.rowCount}`);
    console.log(` - Permissions with multiple owners: ${[...owners.values()].filter(x => x.size > 1).length}`);
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
}

main().catch((err) => {
  console.error('[check:capability-onboarding] FAILED');
  const base = String(err?.message || err);
  if (base === 'AggregateError' && Array.isArray(err?.errors) && err.errors.length) {
    err.errors.forEach((item) => {
      console.error(` - ${String(item?.message || item)}`);
    });
  } else {
    console.error(` - ${base}`);
  }
  process.exit(1);
});
