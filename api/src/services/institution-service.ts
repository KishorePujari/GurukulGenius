import { db } from '../db.js';
import { canCreateInitialSetup, type InitialSetup } from './institution-setup.js';
import { createInitialSetup, readSetupChecks, type SetupChecks } from '../repositories/institution-setup.js';
import { assertTenantPermission, hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function cleanCode(value: unknown): string {
  return cleanText(value).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

function cleanHex(value: unknown, fallback: string): string {
  const v = String(value || '').trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(v) ? v : fallback;
}

function cleanCoordinate(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return Number(n.toFixed(7));
}

function cleanUuidList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const uniq = new Set<string>();
  value.forEach((item) => {
    const v = cleanText(item).toLowerCase();
    if (UUID_PATTERN.test(v)) uniq.add(v);
  });
  return Array.from(uniq);
}

function safeFileStem(value: unknown): string {
  const raw = cleanText(value);
  return raw.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) || 'logo';
}

function extensionFromMime(mimeType: string): string {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return '.jpg';
  if (mime === 'image/webp') return '.webp';
  return '';
}

function isSupportedImageMime(mimeType: string): boolean {
  return mimeType === 'image/png' || mimeType === 'image/jpeg' || mimeType === 'image/jpg' || mimeType === 'image/webp';
}

function hasRole(access: { roleCode: string; roleCodes: string[] }, expected: string[]): boolean {
  const set = new Set((access.roleCodes || []).map((x) => String(x || '').toUpperCase()));
  set.add(String(access.roleCode || '').toUpperCase());
  return expected.some((role) => set.has(String(role).toUpperCase()));
}

function canUseInstitutionProfile(access: { isCompanyRole: boolean }): boolean {
  return Boolean(access.isCompanyRole);
}

function canUseCampusProfile(access: { isCompanyRole: boolean; roleCode: string; roleCodes: string[] }): boolean {
  if (access.isCompanyRole) return true;
  return hasRole(access, ['CHAIRMAN_FOUNDER', 'SUPER_ADMIN']);
}

function canUseAcademicYearSettings(access: { isCompanyRole: boolean; roleCode: string; roleCodes: string[] }): boolean {
  if (access.isCompanyRole) return true;
  return hasRole(access, ['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);
}

function resolveInstitutionIdByAccess(access: { isCompanyRole: boolean; tenantId: string }, requestedInstitutionId?: string): string {
  return access.isCompanyRole
    ? cleanText(requestedInstitutionId) || cleanText(access.tenantId)
    : cleanText(access.tenantId);
}

type ResolvedAcademicYear =
  | { ok: true; academicYearId: string; yearCode: string; displayName: string }
  | { ok: false; error: string };

async function resolveAcademicYearForInstitution(input: {
  institutionId: string;
  academicYearId?: string;
}): Promise<ResolvedAcademicYear> {
  const requestedAcademicYearId = cleanText(input.academicYearId);
  if (requestedAcademicYearId) {
    const row = await db.query(
      `SELECT id::text AS academic_year_id, year_code, display_name
       FROM institution_academic_years
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND is_active = TRUE
       LIMIT 1`,
      [requestedAcademicYearId, input.institutionId]
    );
    if (!row.rowCount) return { ok: false, error: 'Academic year not found for institution' };
    const item = row.rows[0] as any;
    return {
      ok: true,
      academicYearId: String(item.academic_year_id),
      yearCode: String(item.year_code || ''),
      displayName: String(item.display_name || item.year_code || '')
    };
  }

  const current = await db.query(
    `SELECT id::text AS academic_year_id, year_code, display_name
     FROM institution_academic_years
     WHERE institution_id = $1::uuid
       AND is_active = TRUE
     ORDER BY is_current DESC, COALESCE(start_date, DATE '1900-01-01') DESC, year_code DESC
     LIMIT 1`,
    [input.institutionId]
  );
  if (!current.rowCount) return { ok: false, error: 'No academic year configured for institution' };
  const item = current.rows[0] as any;
  return {
    ok: true,
    academicYearId: String(item.academic_year_id),
    yearCode: String(item.year_code || ''),
    displayName: String(item.display_name || item.year_code || '')
  };
}

export async function listInstitutionAcademicYears(input: {
  token: string;
  institutionId?: string;
  includeInactive?: boolean;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      canManage: boolean;
      currentAcademicYearId: string | null;
      academicYears: Array<{
        academicYearId: string;
        yearCode: string;
        displayName: string;
        startDate: string | null;
        endDate: string | null;
        isCurrent: boolean;
        isActive: boolean;
      }>;
    }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['campus.read', 'campus.manage', 'institution.read', 'institution.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to view academic years'
  });
  if (!auth.ok) return auth;
  if (!canUseAcademicYearSettings(auth.access)) return { ok: false, error: 'Not allowed to view academic years' };

  const institutionId = resolveInstitutionIdByAccess(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'institutionId is required' };
  const includeInactive = Boolean(input.includeInactive);

  const params: unknown[] = [institutionId];
  const rows = await db.query(
    `SELECT
       id::text AS academic_year_id,
       year_code,
       display_name,
       start_date,
       end_date,
       is_current,
       is_active
     FROM institution_academic_years
     WHERE institution_id = $1::uuid
       ${includeInactive ? '' : 'AND is_active = TRUE'}
     ORDER BY COALESCE(start_date, DATE '1900-01-01') DESC, year_code DESC`,
    params
  );

  const academicYears = rows.rows.map((row: any) => ({
    academicYearId: String(row.academic_year_id || ''),
    yearCode: String(row.year_code || ''),
    displayName: String(row.display_name || row.year_code || ''),
    startDate: row.start_date ? String(row.start_date) : null,
    endDate: row.end_date ? String(row.end_date) : null,
    isCurrent: Boolean(row.is_current),
    isActive: Boolean(row.is_active)
  }));

  const current = academicYears.find((x: { isCurrent: boolean }) => x.isCurrent) || academicYears[0] || null;
  return {
    ok: true,
    institutionId,
    canManage: auth.access.isCompanyRole && hasAnyPermission(auth.access.permissions, ['institution.manage', 'campus.manage', 'access_control.manage']),
    currentAcademicYearId: current ? current.academicYearId : null,
    academicYears
  };
}

export async function upsertInstitutionAcademicYear(input: {
  token: string;
  institutionId?: string;
  academicYearId?: string;
  yearCode: string;
  displayName?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  isActive?: boolean;
}): Promise<
  | { ok: true; academicYearId: string }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['institution.manage', 'campus.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage academic years'
  });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole) return { ok: false, error: 'Not allowed to manage academic years' };

  const institutionId = resolveInstitutionIdByAccess(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

  const academicYearId = cleanText(input.academicYearId);
  const yearCode = cleanText(input.yearCode).replace(/\s+/g, '');
  const displayName = cleanText(input.displayName) || yearCode;
  const startDate = cleanText(input.startDate) || null;
  const endDate = cleanText(input.endDate) || null;
  const isActive = input.isActive !== false;
  const isCurrent = Boolean(input.isCurrent) && isActive;
  const actorAccountId = auth.access.accountId || null;

  if (!yearCode) return { ok: false, error: 'Academic year code is required' };
  if (yearCode.length > 20) return { ok: false, error: 'Academic year code is too long' };
  if (displayName.length > 80) return { ok: false, error: 'Display name is too long' };
  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return { ok: false, error: 'Invalid start date format' };
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return { ok: false, error: 'Invalid end date format' };
  if (startDate && endDate && startDate > endDate) return { ok: false, error: 'Start date must be before end date' };

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    let savedAcademicYearId = '';
    if (academicYearId) {
      const out = await client.query(
        `UPDATE institution_academic_years
         SET year_code = $2,
             display_name = $3,
             start_date = $4::date,
             end_date = $5::date,
             is_active = $6,
             is_current = CASE WHEN $6 = FALSE THEN FALSE ELSE is_current END,
             updated_by = $7::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
           AND institution_id = $8::uuid
         RETURNING id::text AS academic_year_id`,
        [academicYearId, yearCode, displayName, startDate, endDate, isActive, actorAccountId, institutionId]
      );
      if (!out.rowCount) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'Academic year not found' };
      }
      savedAcademicYearId = String((out.rows[0] as any).academic_year_id);
    } else {
      const out = await client.query(
        `INSERT INTO institution_academic_years
          (institution_id, year_code, display_name, start_date, end_date, is_current, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          ($1::uuid, $2, $3, $4::date, $5::date, FALSE, $6, $7::uuid, $7::uuid, NOW(), NOW())
         RETURNING id::text AS academic_year_id`,
        [institutionId, yearCode, displayName, startDate, endDate, isActive, actorAccountId]
      );
      savedAcademicYearId = String((out.rows[0] as any).academic_year_id);
    }

    if (isCurrent) {
      await client.query(
        `UPDATE institution_academic_years
         SET is_current = (id = $2::uuid),
             updated_by = $3::uuid,
             updated_at = NOW()
         WHERE institution_id = $1::uuid
           AND is_active = TRUE`,
        [institutionId, savedAcademicYearId, actorAccountId]
      );
    } else {
      const current = await client.query(
        `SELECT id::text AS academic_year_id
         FROM institution_academic_years
         WHERE institution_id = $1::uuid
           AND is_active = TRUE
           AND is_current = TRUE
         LIMIT 1`,
        [institutionId]
      );
      if (!current.rowCount) {
        const fallback = await client.query(
          `SELECT id::text AS academic_year_id
           FROM institution_academic_years
           WHERE institution_id = $1::uuid
             AND is_active = TRUE
           ORDER BY COALESCE(start_date, DATE '1900-01-01') DESC, year_code DESC
           LIMIT 1`,
          [institutionId]
        );
        if (fallback.rowCount) {
          const fallbackId = String((fallback.rows[0] as any).academic_year_id);
          await client.query(
            `UPDATE institution_academic_years
             SET is_current = (id = $2::uuid),
                 updated_by = $3::uuid,
                 updated_at = NOW()
             WHERE institution_id = $1::uuid
               AND is_active = TRUE`,
            [institutionId, fallbackId, actorAccountId]
          );
        }
      }
    }

    await client.query('COMMIT');
    return { ok: true, academicYearId: savedAcademicYearId };
  } catch (error) {
    await client.query('ROLLBACK');
    const message = error instanceof Error ? error.message : 'Failed to save academic year';
    if (/uq_institution_academic_years_code|institution_academic_years_institution_id_year_code_key/i.test(message)) {
      return { ok: false, error: 'Academic year code already exists for institution' };
    }
    return { ok: false, error: message };
  } finally {
    client.release();
  }
}

export async function setInstitutionCurrentAcademicYear(input: {
  token: string;
  institutionId?: string;
  academicYearId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['institution.manage', 'campus.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage academic years'
  });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole) return { ok: false, error: 'Not allowed to manage academic years' };

  const institutionId = resolveInstitutionIdByAccess(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'institutionId is required' };
  const actorAccountId = auth.access.accountId || null;
  const targetAcademicYearId = cleanText(input.academicYearId);
  if (!targetAcademicYearId) return { ok: false, error: 'academicYearId is required' };

  const target = await db.query(
    `SELECT 1
     FROM institution_academic_years
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND is_active = TRUE
     LIMIT 1`,
    [targetAcademicYearId, institutionId]
  );
  if (!target.rowCount) return { ok: false, error: 'Academic year not found or inactive' };

  await db.query(
    `UPDATE institution_academic_years
     SET is_current = (id = $2::uuid),
         updated_by = $3::uuid,
         updated_at = NOW()
     WHERE institution_id = $1::uuid
       AND is_active = TRUE`,
    [institutionId, targetAcademicYearId, actorAccountId]
  );
  return { ok: true };
}

export async function listInstitutions(input: {
  token: string;
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
}): Promise<
  | {
    ok: true;
    canManage: boolean;
    canCreateInitialSetup: boolean;
    institutions: Array<{
      setupChecks?: SetupChecks;
      institutionId: string;
      code: string;
      name: string;
      title: string;
      shortTitle: string;
      legalName: string;
      tagline: string;
      logoUrl: string;
      faviconUrl: string;
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      themeJson: Record<string, unknown>;
      pdfWatermarkText: string;
      defaultLanguage: string;
      timezone: string;
      currencyCode: string;
      otpLoginEnabled: boolean;
      isActive: boolean;
      enabledBoardIds: string[];
      enabledBoardNames: string[];
    }>;
    total: number;
    totalPages: number;
    page: number;
    pageSize: number;
  }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    anyOf: ['institution.read', 'institution.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to view institutions'
  });
  if (!auth.ok) return auth;
  if (!canUseInstitutionProfile(auth.access)) return { ok: false, error: 'Not allowed to view institution profile' };

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(input.pageSize || 10)));
  const offset = (page - 1) * pageSize;
  const search = cleanText(input.search).toLowerCase();

  const params: unknown[] = [];
  const filters: string[] = [];

  if (!auth.access.isCompanyRole) {
    params.push(auth.access.tenantId);
    filters.push(`i.id = $${params.length}::uuid`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    filters.push(`(LOWER(i.code) LIKE $${idx} OR LOWER(i.name) LIKE $${idx} OR LOWER(i.timezone) LIKE $${idx})`);
  }

  if (typeof input.isActive === 'boolean') {
    params.push(Boolean(input.isActive));
    filters.push(`i.is_active = $${params.length}`);
  }

  const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM institutions i ${whereSql}`, params);
  const total = Number((countResult.rows[0] as any)?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  params.push(pageSize, offset);
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;

  const rows = await db.query(
    `SELECT
       i.id::text AS institution_id,
       i.code,
       i.name,
       COALESCE(i.title, '') AS title,
       COALESCE(i.short_title, '') AS short_title,
       COALESCE(i.legal_name, '') AS legal_name,
       COALESCE(i.tagline, '') AS tagline,
       COALESCE(i.logo_url, '') AS logo_url,
       COALESCE(i.favicon_url, '') AS favicon_url,
       COALESCE(i.primary_color, '#2B9348') AS primary_color,
       COALESCE(i.secondary_color, '#55A630') AS secondary_color,
       COALESCE(i.accent_color, '#1A2C17') AS accent_color,
       COALESCE(i.theme_json, '{}'::jsonb) AS theme_json,
       COALESCE(i.pdf_watermark_text, '') AS pdf_watermark_text,
       COALESCE(i.default_language, 'en') AS default_language,
       i.timezone,
       COALESCE(i.currency_code, 'INR') AS currency_code,
       i.otp_login_enabled,
       i.is_active,
       COALESCE(board_map.enabled_board_ids, ARRAY[]::text[]) AS enabled_board_ids,
       COALESCE(board_map.enabled_board_names, ARRAY[]::text[]) AS enabled_board_names
     FROM institutions i
     LEFT JOIN LATERAL (
       SELECT
         ARRAY_REMOVE(ARRAY_AGG(ieb.board_id::text ORDER BY pb.board_name), NULL) AS enabled_board_ids,
         ARRAY_REMOVE(ARRAY_AGG(pb.board_name ORDER BY pb.board_name), NULL) AS enabled_board_names
       FROM institution_enabled_boards ieb
       JOIN product_boards pb
         ON pb.id = ieb.board_id
       WHERE ieb.institution_id = i.id
         AND ieb.is_enabled = TRUE
     ) board_map ON TRUE
     ${whereSql}
     ORDER BY i.name ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  const canSetup = canCreateInitialSetup(auth.access);
  const checks = canSetup ? await readSetupChecks(db, rows.rows.map((row: {institution_id: string}) => row.institution_id)) : null;
  return {
    ok: true,
    canCreateInitialSetup: canSetup,
    canManage:
      auth.access.isCompanyRole &&
      hasAnyPermission(auth.access.permissions, ['institution.manage', 'access_control.manage']),
    institutions: rows.rows.map((row: any) => ({
      setupChecks: checks?.get(row.institution_id),
      institutionId: String(row.institution_id),
      code: String(row.code || ''),
      name: String(row.name || ''),
      title: String(row.title || ''),
      shortTitle: String(row.short_title || ''),
      legalName: String(row.legal_name || ''),
      tagline: String(row.tagline || ''),
      logoUrl: String(row.logo_url || ''),
      faviconUrl: String(row.favicon_url || ''),
      primaryColor: String(row.primary_color || '#2B9348'),
      secondaryColor: String(row.secondary_color || '#55A630'),
      accentColor: String(row.accent_color || '#1A2C17'),
      themeJson: row.theme_json && typeof row.theme_json === 'object' ? row.theme_json : {},
      pdfWatermarkText: String(row.pdf_watermark_text || ''),
      defaultLanguage: String(row.default_language || 'en'),
      timezone: String(row.timezone || 'Asia/Kolkata'),
      currencyCode: String(row.currency_code || 'INR'),
      otpLoginEnabled: Boolean(row.otp_login_enabled),
      isActive: Boolean(row.is_active),
      enabledBoardIds: Array.isArray(row.enabled_board_ids) ? row.enabled_board_ids.map((x: unknown) => String(x || '')) : [],
      enabledBoardNames: Array.isArray(row.enabled_board_names) ? row.enabled_board_names.map((x: unknown) => String(x || '')) : []
    })),
    total,
    totalPages,
    page,
    pageSize
  };
}

export async function upsertInstitution(input: {
  initialSetup?: InitialSetup;
  token: string;
  institutionId?: string;
  code: string;
  name: string;
  title?: string;
  shortTitle?: string;
  legalName?: string;
  tagline?: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  themeJson?: Record<string, unknown>;
  pdfWatermarkText?: string;
  defaultLanguage?: string;
  timezone?: string;
  currencyCode?: string;
  otpLoginEnabled?: boolean;
  isActive?: boolean;
  enabledBoardIds?: string[];
}): Promise<{ ok: true; institutionId: string } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['institution.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage institutions'
  });
  if (!auth.ok) return auth;
  if (!canUseInstitutionProfile(auth.access)) return { ok: false, error: 'Not allowed to manage institution profile' };
  const access = auth.access;
  if (input.initialSetup && (input.institutionId || !canCreateInitialSetup(access))) {
    return { ok: false, error: 'Not allowed to provision a campus and year for this institution' };
  }

  const code = cleanCode(input.code);
  const name = cleanText(input.name);
  const title = cleanText(input.title) || name;
  const shortTitle = cleanText(input.shortTitle);
  const legalName = cleanText(input.legalName);
  const tagline = cleanText(input.tagline);
  const logoUrl = cleanText(input.logoUrl);
  const faviconUrl = cleanText(input.faviconUrl);
  const primaryColor = cleanHex(input.primaryColor, '#2B9348');
  const secondaryColor = cleanHex(input.secondaryColor, '#55A630');
  const accentColor = cleanHex(input.accentColor, '#1A2C17');
  const themeJson = input.themeJson && typeof input.themeJson === 'object' && !Array.isArray(input.themeJson) ? input.themeJson : {};
  const pdfWatermarkText = cleanText(input.pdfWatermarkText);
  const defaultLanguage = cleanText(input.defaultLanguage).toLowerCase() || 'en';
  const timezone = cleanText(input.timezone) || 'Asia/Kolkata';
  const currencyCode = cleanText(input.currencyCode).toUpperCase() || 'INR';
  const otpLoginEnabled = input.otpLoginEnabled !== false;
  const isActive = input.isActive !== false;
  const enabledBoardIds = cleanUuidList(input.enabledBoardIds);

  if (!code || !name) return { ok: false, error: 'Institution code and name are required' };

  if (!input.institutionId && !access.isCompanyRole) {
    return { ok: false, error: 'Only company roles can create institutions' };
  }

  async function syncEnabledBoards(client: { query: typeof db.query }, institutionId: string): Promise<void> {
    await client.query(
      `UPDATE institution_enabled_boards
       SET is_enabled = FALSE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE institution_id = $1::uuid`,
      [institutionId, access.accountId || null]
    );

    if (!enabledBoardIds.length) return;

    await client.query(
      `INSERT INTO institution_enabled_boards
        (institution_id, board_id, is_enabled, created_by, updated_by, created_at, updated_at)
       SELECT $1::uuid, pb.id, TRUE, $3::uuid, $3::uuid, NOW(), NOW()
       FROM product_boards pb
       WHERE pb.id = ANY($2::uuid[])
       ON CONFLICT (institution_id, board_id) DO UPDATE
         SET is_enabled = TRUE,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()`,
      [institutionId, enabledBoardIds, access.accountId || null]
    );
  }

  if (input.institutionId) {
    if (!access.isCompanyRole && input.institutionId !== access.tenantId) {
      return { ok: false, error: 'Not authorized for institution' };
    }
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const updateResult = await client.query(
        `UPDATE institutions
         SET code = $2,
             name = $3,
             title = $4,
             short_title = $5,
             legal_name = $6,
             tagline = $7,
             logo_url = $8,
             favicon_url = $9,
             primary_color = $10,
             secondary_color = $11,
             accent_color = $12,
             theme_json = $13::jsonb,
             pdf_watermark_text = $14,
             default_language = $15,
             timezone = $16,
             currency_code = $17,
             otp_login_enabled = $18,
             is_active = $19,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id::text AS institution_id`,
        [
          input.institutionId,
          code,
          name,
          title,
          shortTitle || null,
          legalName || null,
          tagline || null,
          logoUrl || null,
          faviconUrl || null,
          primaryColor,
          secondaryColor,
          accentColor,
          JSON.stringify(themeJson),
          pdfWatermarkText || null,
          defaultLanguage,
          timezone,
          currencyCode,
          otpLoginEnabled,
          isActive
        ]
      );
      if (!updateResult.rowCount) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'Institution not found' };
      }
      const institutionId = String((updateResult.rows[0] as any).institution_id);
      await syncEnabledBoards(client, institutionId);
      await client.query('COMMIT');
      return { ok: true, institutionId };
    } catch (error) {
      await client.query('ROLLBACK');
      return { ok: false, error: error instanceof Error ? error.message : 'Failed to save institution' };
    } finally {
      client.release();
    }
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const insertResult = await client.query(
      `INSERT INTO institutions
        (code, name, title, short_title, legal_name, tagline, logo_url, favicon_url, primary_color, secondary_color, accent_color, theme_json, pdf_watermark_text, default_language, timezone, currency_code, otp_login_enabled, is_active, created_at, updated_at, launch_state,core_defaults)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18, NOW(), NOW(), 'DRAFT',true)
       RETURNING id::text AS institution_id`,
      [
        code,
        name,
        title,
        shortTitle || null,
        legalName || null,
        tagline || null,
        logoUrl || null,
        faviconUrl || null,
        primaryColor,
        secondaryColor,
        accentColor,
        JSON.stringify(themeJson),
        pdfWatermarkText || null,
        defaultLanguage,
        timezone,
        currencyCode,
        otpLoginEnabled,
        isActive
      ]
    );
    const institutionId = String((insertResult.rows[0] as any).institution_id);
    await syncEnabledBoards(client, institutionId);
    if (input.initialSetup) await createInitialSetup(client, institutionId, access, input.initialSetup);
    await client.query('COMMIT');
    return { ok: true, institutionId };
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as {code?: string}).code === '23505') {
      return { ok: false, error: 'This code already exists. Check the institution list before retrying.' };
    }
    console.error('institution_create_failed', {code: (error as {code?: string}).code});
    return { ok: false, error: 'Institution setup failed. No changes were saved.' };
  } finally {
    client.release();
  }
}

export async function uploadInstitutionLogo(input: {
  token: string;
  institutionId?: string;
  fileName?: string;
  mimeType: string;
  dataBase64: string;
}): Promise<{ ok: true; logoPath: string; logoUrl: string } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['institution.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage institutions'
  });
  if (!auth.ok) return auth;
  if (!canUseInstitutionProfile(auth.access)) return { ok: false, error: 'Not allowed to manage institution profile' };

  const mimeType = cleanText(input.mimeType).toLowerCase();
  if (!isSupportedImageMime(mimeType)) {
    return { ok: false, error: 'Only PNG, JPG, JPEG and WEBP files are supported' };
  }

  const rawBase64 = cleanText(input.dataBase64).replace(/^data:[^;]+;base64,/, '');
  if (!rawBase64) return { ok: false, error: 'Image content is required' };

  let fileBuffer: Buffer;
  try {
    fileBuffer = Buffer.from(rawBase64, 'base64');
  } catch (_err) {
    return { ok: false, error: 'Invalid image data' };
  }
  if (!fileBuffer.length) return { ok: false, error: 'Invalid image data' };
  const maxBytes = 2 * 1024 * 1024;
  if (fileBuffer.length > maxBytes) return { ok: false, error: 'Image must be <= 2MB' };

  const institutionId = cleanText(input.institutionId) || auth.access.tenantId;
  if (!auth.access.isCompanyRole && institutionId !== auth.access.tenantId) {
    return { ok: false, error: 'Not authorized for institution' };
  }

  const ext = extensionFromMime(mimeType);
  if (!ext) return { ok: false, error: 'Unsupported image type' };
  const stem = safeFileStem(input.fileName || 'logo');
  const fileName = `${institutionId}-${stem}-${randomUUID().slice(0, 12)}${ext}`;
  const relativePath = path.posix.join('institution-logos', fileName);

  const absoluteDir = path.resolve(process.cwd(), 'uploads', 'institution-logos');
  await mkdir(absoluteDir, { recursive: true });
  await writeFile(path.resolve(absoluteDir, fileName), fileBuffer);

  const logoPath = `/${path.posix.join('uploads', relativePath)}`;
  return {
    ok: true,
    logoPath,
    logoUrl: logoPath
  };
}

export async function setInstitutionActive(input: {
  token: string;
  institutionId: string;
  isActive: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['institution.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage institutions'
  });
  if (!auth.ok) return auth;
  if (!canUseInstitutionProfile(auth.access)) return { ok: false, error: 'Not allowed to manage institution profile' };
  if (!auth.access.isCompanyRole) {
    return { ok: false, error: 'Only company roles can activate/deactivate institutions' };
  }

  const result = await db.query(
    `UPDATE institutions
     SET is_active = $2, updated_at = NOW()
     WHERE id = $1::uuid`,
    [input.institutionId, Boolean(input.isActive)]
  );
  if (!result.rowCount) return { ok: false, error: 'Institution not found' };
  return { ok: true };
}

export async function listCampuses(input: {
  token: string;
  institutionId?: string;
  academicYearId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<
  | {
    ok: true;
    canManage: boolean;
    institutionId: string;
    selectedAcademicYearId: string;
    selectedAcademicYearLabel: string;
    campuses: Array<{
      campusId: string;
      code: string;
      name: string;
      campusPrintLabel: string;
      receiptPrefix: string;
      certificatePrefix: string;
      addressLine1: string;
      addressLine2: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      contactPhone: string;
      contactEmail: string;
      websiteUrl: string;
      latitude: number | null;
      longitude: number | null;
      isActive: boolean;
      enabledCourseIds: string[];
      enabledCourseNames: string[];
      courseSections: Array<{
        courseId: string;
        sectionName: string;
        sortOrder: number;
      }>;
    }>;
    total: number;
    totalPages: number;
    page: number;
    pageSize: number;
  }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['campus.read', 'campus.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to view campuses'
  });
  if (!auth.ok) return auth;
  if (!canUseCampusProfile(auth.access)) return { ok: false, error: 'Not allowed to view campus profile' };

  const institutionId = auth.access.isCompanyRole
    ? cleanText(input.institutionId) || auth.access.tenantId
    : auth.access.tenantId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };
  const resolvedAcademicYear = await resolveAcademicYearForInstitution({
    institutionId,
    academicYearId: input.academicYearId
  });
  if (!resolvedAcademicYear.ok) return resolvedAcademicYear;
  const resolvedAcademicYearId = resolvedAcademicYear.academicYearId;
  const resolvedAcademicYearLabel = resolvedAcademicYear.displayName || resolvedAcademicYear.yearCode;

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.min(100, Math.max(5, Number(input.pageSize || 10)));
  const offset = (page - 1) * pageSize;
  const search = cleanText(input.search).toLowerCase();

  const params: unknown[] = [institutionId];
  let whereSql = `WHERE c.institution_id = $1::uuid`;
  if (search) {
    params.push(`%${search}%`);
    whereSql += ` AND (LOWER(c.code) LIKE $2 OR LOWER(c.name) LIKE $2)`;
  }

  const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM campuses c ${whereSql}`, params);
  const total = Number((countResult.rows[0] as any)?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const academicYearParam = params.push(resolvedAcademicYearId);
  params.push(pageSize, offset);
  const rows = await db.query(
    `SELECT
       c.id::text AS campus_id,
       c.code,
       c.name,
       COALESCE(c.campus_print_label, '') AS campus_print_label,
       COALESCE(c.receipt_prefix, '') AS receipt_prefix,
       COALESCE(c.certificate_prefix, '') AS certificate_prefix,
       COALESCE(c.address_line1, '') AS address_line1,
       COALESCE(c.address_line2, '') AS address_line2,
       COALESCE(c.city, '') AS city,
       COALESCE(c.state, '') AS state,
       COALESCE(c.postal_code, '') AS postal_code,
       COALESCE(c.country, '') AS country,
       COALESCE(c.contact_phone, '') AS contact_phone,
       COALESCE(c.contact_email, '') AS contact_email,
       COALESCE(c.website_url, '') AS website_url,
       c.latitude,
       c.longitude,
       c.is_active,
       COALESCE(course_map.enabled_course_ids, ARRAY[]::text[]) AS enabled_course_ids,
       COALESCE(course_map.enabled_course_names, ARRAY[]::text[]) AS enabled_course_names,
       COALESCE(section_map.course_sections, '[]'::jsonb) AS course_sections
     FROM campuses c
     LEFT JOIN LATERAL (
       SELECT
         ARRAY_REMOVE(ARRAY_AGG(cco.course_id::text ORDER BY ic.course_name), NULL) AS enabled_course_ids,
         ARRAY_REMOVE(ARRAY_AGG(ic.course_name ORDER BY ic.course_name), NULL) AS enabled_course_names
       FROM campus_course_offerings cco
       JOIN institution_courses ic
         ON ic.id = cco.course_id
       WHERE cco.campus_id = c.id
         AND cco.academic_year_id = $${academicYearParam}::uuid
         AND cco.is_enabled = TRUE
         AND cco.is_active = TRUE
     ) course_map ON TRUE
     LEFT JOIN LATERAL (
       SELECT
         JSONB_AGG(
           JSONB_BUILD_OBJECT(
             'courseId', cco.course_id::text,
             'sectionName', cs.section_name,
             'sortOrder', cs.sort_order
           )
           ORDER BY cco.course_id, cs.sort_order, LOWER(cs.section_name)
         ) AS course_sections
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco
         ON cco.id = cs.campus_course_offering_id
       WHERE cco.campus_id = c.id
         AND cco.academic_year_id = $${academicYearParam}::uuid
         AND cs.is_active = TRUE
     ) section_map ON TRUE
     ${whereSql}
     ORDER BY c.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    ok: true,
    canManage: auth.access.isCompanyRole && hasAnyPermission(auth.access.permissions, ['campus.manage', 'access_control.manage']),
    institutionId,
    selectedAcademicYearId: resolvedAcademicYearId,
    selectedAcademicYearLabel: resolvedAcademicYearLabel,
    campuses: rows.rows.map((row: any) => ({
      campusId: String(row.campus_id),
      code: String(row.code || ''),
      name: String(row.name || ''),
      campusPrintLabel: String(row.campus_print_label || ''),
      receiptPrefix: String(row.receipt_prefix || ''),
      certificatePrefix: String(row.certificate_prefix || ''),
      addressLine1: String(row.address_line1 || ''),
      addressLine2: String(row.address_line2 || ''),
      city: String(row.city || ''),
      state: String(row.state || ''),
      postalCode: String(row.postal_code || ''),
      country: String(row.country || ''),
      contactPhone: String(row.contact_phone || ''),
      contactEmail: String(row.contact_email || ''),
      websiteUrl: String(row.website_url || ''),
      latitude: row.latitude == null ? null : Number(row.latitude),
      longitude: row.longitude == null ? null : Number(row.longitude),
      isActive: Boolean(row.is_active),
      enabledCourseIds: Array.isArray(row.enabled_course_ids) ? row.enabled_course_ids.map((x: unknown) => String(x || '')) : [],
      enabledCourseNames: Array.isArray(row.enabled_course_names) ? row.enabled_course_names.map((x: unknown) => String(x || '')) : [],
      courseSections: Array.isArray(row.course_sections)
        ? row.course_sections
          .map((item: any) => ({
            courseId: String(item?.courseId || ''),
            sectionName: String(item?.sectionName || ''),
            sortOrder: Number(item?.sortOrder || 100)
          }))
          .filter((item: { courseId: string; sectionName: string }) => item.courseId && item.sectionName)
        : []
    })),
    total,
    totalPages,
    page,
    pageSize
  };
}

export async function upsertCampus(input: {
  token: string;
  institutionId?: string;
  academicYearId?: string;
  campusId?: string;
  code: string;
  name: string;
  campusPrintLabel?: string;
  receiptPrefix?: string;
  certificatePrefix?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  contactPhone?: string;
  contactEmail?: string;
  websiteUrl?: string;
  latitude?: number;
  longitude?: number;
  isActive?: boolean;
  enabledCourseIds?: string[];
  courseSections?: Array<{
    courseId: string;
    sectionNames: string[];
  }>;
}): Promise<{ ok: true; campusId: string } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['campus.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage campuses'
  });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole) return { ok: false, error: 'Not allowed to manage campus profile' };

  const institutionId = auth.access.isCompanyRole
    ? cleanText(input.institutionId) || auth.access.tenantId
    : auth.access.tenantId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };
  const resolvedAcademicYear = await resolveAcademicYearForInstitution({
    institutionId,
    academicYearId: input.academicYearId
  });
  if (!resolvedAcademicYear.ok) return resolvedAcademicYear;
  const resolvedAcademicYearId = resolvedAcademicYear.academicYearId;

  const code = cleanCode(input.code);
  const name = cleanText(input.name);
  const campusPrintLabel = cleanText(input.campusPrintLabel);
  const receiptPrefix = cleanCode(input.receiptPrefix || '').slice(0, 20);
  const certificatePrefix = cleanCode(input.certificatePrefix || '').slice(0, 20);
  const addressLine1 = cleanText(input.addressLine1);
  const addressLine2 = cleanText(input.addressLine2);
  const city = cleanText(input.city);
  const state = cleanText(input.state);
  const postalCode = cleanText(input.postalCode);
  const country = cleanText(input.country);
  const contactPhone = cleanText(input.contactPhone);
  const contactEmail = cleanText(input.contactEmail);
  const websiteUrl = cleanText(input.websiteUrl);
  const latitude = cleanCoordinate(input.latitude, -90, 90);
  const longitude = cleanCoordinate(input.longitude, -180, 180);
  const isActive = input.isActive !== false;
  const actorAccountId = auth.access.accountId || null;
  const normalizedSections = (Array.isArray(input.courseSections) ? input.courseSections : [])
    .map((row) => {
      const courseId = cleanText((row as any)?.courseId);
      const rawNames = Array.isArray((row as any)?.sectionNames) ? (row as any).sectionNames : [];
      const sectionNames = Array.from(
        new Set(
          rawNames
            .map((name: unknown) => cleanText(name))
            .filter(Boolean)
            .map((name: string) => name.slice(0, 80))
        )
      );
      return { courseId, sectionNames };
    })
    .filter((row) => row.courseId && row.sectionNames.length > 0);
  const enabledCourseIds = Array.from(
    new Set(
      (Array.isArray(input.enabledCourseIds) ? input.enabledCourseIds : [])
        .map((item) => cleanText(item))
        .filter(Boolean)
        .concat(normalizedSections.map((row) => row.courseId))
    )
  );
  const enabledSet = new Set(enabledCourseIds);
  const courseSections = normalizedSections.filter((row) => enabledSet.has(row.courseId));
  if (!code || !name) return { ok: false, error: 'Campus code and name are required' };

  async function syncEnabledCourses(
    client: { query: typeof db.query },
    campusId: string
  ): Promise<Map<string, string>> {
    await client.query(
      `UPDATE campus_course_offerings
       SET is_enabled = FALSE,
           is_active = TRUE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE campus_id = $1::uuid
         AND academic_year_id = $3::uuid`,
      [campusId, actorAccountId, resolvedAcademicYearId]
    );
    if (!enabledCourseIds.length) return new Map<string, string>();
    const upsert = await client.query(
      `INSERT INTO campus_course_offerings
        (institution_id, campus_id, course_id, academic_year_id, is_enabled, seats_filled, is_active, created_by, updated_by, created_at, updated_at)
       SELECT $3::uuid, $1::uuid, ic.id, $5::uuid, TRUE, 0, TRUE, $4::uuid, $4::uuid, NOW(), NOW()
       FROM institution_courses ic
       WHERE ic.id = ANY($2::uuid[])
         AND ic.institution_id = $3::uuid
       ON CONFLICT (campus_id, course_id, academic_year_id) DO UPDATE
         SET is_enabled = TRUE,
             is_active = TRUE,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING course_id::text AS course_id, id::text AS offering_id`,
      [campusId, enabledCourseIds, institutionId, actorAccountId, resolvedAcademicYearId]
    );
    return new Map<string, string>(
      upsert.rows.map((row: any) => [String(row.course_id || ''), String(row.offering_id || '')]).filter((pair: string[]) => pair[0] && pair[1])
    );
  }

  async function syncCourseSections(
    client: { query: typeof db.query },
    campusId: string,
    offeringMap: Map<string, string>
  ): Promise<void> {
    await client.query(
      `DELETE FROM campus_course_sections
       WHERE campus_id = $1::uuid
         AND campus_course_offering_id IN (
           SELECT id
           FROM campus_course_offerings
           WHERE campus_id = $1::uuid
             AND academic_year_id = $2::uuid
         )`,
      [campusId, resolvedAcademicYearId]
    );
    if (!courseSections.length) return;

    for (const row of courseSections) {
      const offeringId = offeringMap.get(row.courseId);
      if (!offeringId) continue;
      for (let index = 0; index < row.sectionNames.length; index += 1) {
        const sectionName = row.sectionNames[index];
        await client.query(
          `INSERT INTO campus_course_sections
            (campus_id, course_id, campus_course_offering_id, section_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, TRUE, $6::uuid, $6::uuid, NOW(), NOW())
           ON CONFLICT (campus_course_offering_id, section_name) DO UPDATE
             SET sort_order = EXCLUDED.sort_order,
                 is_active = TRUE,
                 updated_by = EXCLUDED.updated_by,
                 updated_at = NOW()`,
          [campusId, row.courseId, offeringId, sectionName, (index + 1) * 10, actorAccountId]
        );
      }
    }
  }

  if (input.campusId) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const updateResult = await client.query(
        `UPDATE campuses
         SET code = $2,
             name = $3,
             campus_print_label = $4,
             receipt_prefix = $5,
             certificate_prefix = $6,
             address_line1 = $7,
             address_line2 = $8,
             city = $9,
             state = $10,
             postal_code = $11,
             country = $12,
             contact_phone = $13,
             contact_email = $14,
             website_url = $15,
             latitude = $16,
             longitude = $17,
             is_active = $18,
             updated_at = NOW()
         WHERE id = $1::uuid
           AND institution_id = $19::uuid
         RETURNING id::text AS campus_id`,
        [
          input.campusId,
          code,
          name,
          campusPrintLabel || null,
          receiptPrefix || null,
          certificatePrefix || null,
          addressLine1 || null,
          addressLine2 || null,
          city || null,
          state || null,
          postalCode || null,
          country || null,
          contactPhone || null,
          contactEmail || null,
          websiteUrl || null,
          latitude,
          longitude,
          isActive,
          institutionId
        ]
      );
      if (!updateResult.rowCount) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'Campus not found' };
      }
      const campusId = String((updateResult.rows[0] as any).campus_id);
      const offeringMap = await syncEnabledCourses(client, campusId);
      await syncCourseSections(client, campusId, offeringMap);
      await client.query('COMMIT');
      return { ok: true, campusId };
    } catch (error) {
      await client.query('ROLLBACK');
      return { ok: false, error: error instanceof Error ? error.message : 'Failed to save campus' };
    } finally {
      client.release();
    }
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const insertResult = await client.query(
      `INSERT INTO campuses
        (institution_id, code, name, campus_print_label, receipt_prefix, certificate_prefix, address_line1, address_line2, city, state, postal_code, country, contact_phone, contact_email, website_url, latitude, longitude, is_active, created_at, updated_at)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW(), NOW())
       RETURNING id::text AS campus_id`,
      [
        institutionId,
        code,
        name,
        campusPrintLabel || null,
        receiptPrefix || null,
        certificatePrefix || null,
        addressLine1 || null,
        addressLine2 || null,
        city || null,
        state || null,
        postalCode || null,
        country || null,
        contactPhone || null,
        contactEmail || null,
        websiteUrl || null,
        latitude,
        longitude,
        isActive
      ]
    );
    const campusId = String((insertResult.rows[0] as any).campus_id);
    const offeringMap = await syncEnabledCourses(client, campusId);
    await syncCourseSections(client, campusId, offeringMap);
    await client.query('COMMIT');
    return { ok: true, campusId };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to save campus' };
  } finally {
    client.release();
  }
}

export async function getCampusCourseStructure(input: {
  token: string;
  institutionId?: string;
  campusId: string;
  academicYearId: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      campusId: string;
      academicYearId: string;
      enabledCourseIds: string[];
      enabledCourseNames: string[];
      courseSections: Array<{
        courseId: string;
        sectionName: string;
        sortOrder: number;
      }>;
    }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['campus.read', 'campus.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to view campus course structure'
  });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole) return { ok: false, error: 'Not allowed to view campus course structure' };

  const institutionId = auth.access.isCompanyRole
    ? cleanText(input.institutionId) || auth.access.tenantId
    : auth.access.tenantId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

  const campusId = cleanText(input.campusId);
  if (!campusId) return { ok: false, error: 'campusId is required' };
  const resolvedAcademicYear = await resolveAcademicYearForInstitution({
    institutionId,
    academicYearId: input.academicYearId
  });
  if (!resolvedAcademicYear.ok) return resolvedAcademicYear;

  const campusRow = await db.query(
    `SELECT 1
     FROM campuses
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
     LIMIT 1`,
    [campusId, institutionId]
  );
  if (!campusRow.rowCount) return { ok: false, error: 'Campus not found' };

  const courseRows = await db.query(
    `SELECT
       cco.course_id::text AS course_id,
       ic.course_name
     FROM campus_course_offerings cco
     JOIN institution_courses ic ON ic.id = cco.course_id
     WHERE cco.campus_id = $1::uuid
       AND cco.academic_year_id = $2::uuid
       AND cco.is_enabled = TRUE
       AND cco.is_active = TRUE
     ORDER BY ic.sort_order ASC, LOWER(ic.course_name) ASC`,
    [campusId, resolvedAcademicYear.academicYearId]
  );

  const sectionRows = await db.query(
    `SELECT
       cco.course_id::text AS course_id,
       cs.section_name,
       cs.sort_order
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
     WHERE cco.campus_id = $1::uuid
       AND cco.academic_year_id = $2::uuid
       AND cs.is_active = TRUE
     ORDER BY cco.course_id, cs.sort_order ASC, LOWER(cs.section_name) ASC`,
    [campusId, resolvedAcademicYear.academicYearId]
  );

  return {
    ok: true,
    institutionId,
    campusId,
    academicYearId: resolvedAcademicYear.academicYearId,
    enabledCourseIds: courseRows.rows.map((row: any) => String(row.course_id || '')),
    enabledCourseNames: courseRows.rows.map((row: any) => String(row.course_name || '')),
    courseSections: sectionRows.rows
      .map((row: any) => ({
        courseId: String(row.course_id || ''),
        sectionName: String(row.section_name || ''),
        sortOrder: Number(row.sort_order || 100)
      }))
      .filter((row: { courseId: string; sectionName: string }) => row.courseId && row.sectionName)
  };
}

export async function setCampusActive(input: {
  token: string;
  campusId: string;
  institutionId?: string;
  isActive: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const targetInstitutionId = cleanText(input.institutionId);
  // Campus administrators cannot change status. School-wide managers must also
  // be able to reactivate a campus absent from the active-campus list.
  const auth = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole) return { ok: false, error: 'Not allowed to manage campus profile' };
  if (!hasAnyPermission(auth.access.permissions, ['campus.manage', 'access_control.manage'])) {
    return { ok: false, error: 'Not allowed to manage campuses' };
  }

  const institutionId = auth.access.isCompanyRole
    ? targetInstitutionId || auth.access.tenantId
    : auth.access.tenantId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

  try {
    const result = await db.query(
      `UPDATE campuses
     SET is_active = $3, updated_at = NOW()
     WHERE id = $1::uuid
       AND institution_id = $2::uuid`,
    [input.campusId, institutionId, Boolean(input.isActive)]
  );
    if (!result.rowCount) return { ok: false, error: 'Not authorized for campus' };
    return { ok: true };
  } catch (error) {
    if ((error as {code?:string}).code==='GG001') return {ok:false,error:'Renew or increase campus capacity before activation.'};
    throw error;
  }
}
