import { db } from '../db.js';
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

export async function listInstitutions(input: {
  token: string;
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<
  | {
    ok: true;
    canManage: boolean;
    institutions: Array<{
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

  return {
    ok: true,
    canManage:
      auth.access.isCompanyRole &&
      hasAnyPermission(auth.access.permissions, ['institution.manage', 'access_control.manage']),
    institutions: rows.rows.map((row: any) => ({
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
        (code, name, title, short_title, legal_name, tagline, logo_url, favicon_url, primary_color, secondary_color, accent_color, theme_json, pdf_watermark_text, default_language, timezone, currency_code, otp_login_enabled, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18, NOW(), NOW())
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
    await client.query('COMMIT');
    return { ok: true, institutionId };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to save institution' };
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
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<
  | {
    ok: true;
    canManage: boolean;
    institutionId: string;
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
       COALESCE(course_map.enabled_course_names, ARRAY[]::text[]) AS enabled_course_names
     FROM campuses c
     LEFT JOIN LATERAL (
       SELECT
         ARRAY_REMOVE(ARRAY_AGG(cec.course_id::text ORDER BY ic.course_name), NULL) AS enabled_course_ids,
         ARRAY_REMOVE(ARRAY_AGG(ic.course_name ORDER BY ic.course_name), NULL) AS enabled_course_names
       FROM campus_enabled_courses cec
       JOIN institution_courses ic
         ON ic.id = cec.course_id
       WHERE cec.campus_id = c.id
         AND cec.is_enabled = TRUE
     ) course_map ON TRUE
     ${whereSql}
     ORDER BY c.name ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    ok: true,
    canManage: hasAnyPermission(auth.access.permissions, ['campus.manage', 'access_control.manage']),
    institutionId,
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
      enabledCourseNames: Array.isArray(row.enabled_course_names) ? row.enabled_course_names.map((x: unknown) => String(x || '')) : []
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
}): Promise<{ ok: true; campusId: string } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['campus.manage', 'access_control.manage'],
    errorMessage: 'Not allowed to manage campuses'
  });
  if (!auth.ok) return auth;
  if (!canUseCampusProfile(auth.access)) return { ok: false, error: 'Not allowed to manage campus profile' };

  const institutionId = auth.access.isCompanyRole
    ? cleanText(input.institutionId) || auth.access.tenantId
    : auth.access.tenantId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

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
  const enabledCourseIds = Array.from(
    new Set(
      (Array.isArray(input.enabledCourseIds) ? input.enabledCourseIds : [])
        .map((item) => cleanText(item))
        .filter(Boolean)
    )
  );
  if (!code || !name) return { ok: false, error: 'Campus code and name are required' };

  async function syncEnabledCourses(client: { query: typeof db.query }, campusId: string): Promise<void> {
    await client.query(
      `UPDATE campus_enabled_courses
       SET is_enabled = FALSE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE campus_id = $1::uuid`,
      [campusId, actorAccountId]
    );
    if (!enabledCourseIds.length) return;
    await client.query(
      `INSERT INTO campus_enabled_courses
        (campus_id, course_id, is_enabled, created_by, updated_by, created_at, updated_at)
       SELECT $1::uuid, ic.id, TRUE, $4::uuid, $4::uuid, NOW(), NOW()
       FROM institution_courses ic
       WHERE ic.id = ANY($2::uuid[])
         AND ic.institution_id = $3::uuid
       ON CONFLICT (campus_id, course_id) DO UPDATE
         SET is_enabled = TRUE,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()`,
      [campusId, enabledCourseIds, institutionId, actorAccountId]
    );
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
      await syncEnabledCourses(client, campusId);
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
    await syncEnabledCourses(client, campusId);
    await client.query('COMMIT');
    return { ok: true, campusId };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to save campus' };
  } finally {
    client.release();
  }
}

export async function setCampusActive(input: {
  token: string;
  campusId: string;
  institutionId?: string;
  isActive: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const targetInstitutionId = cleanText(input.institutionId);
  const auth = await resolveTenantAccessFromToken({
    token: input.token,
    targetInstitutionId: targetInstitutionId || undefined
  });
  if (!auth.ok) return auth;
  if (!canUseCampusProfile(auth.access)) return { ok: false, error: 'Not allowed to manage campus profile' };
  if (!hasAnyPermission(auth.access.permissions, ['campus.manage', 'access_control.manage'])) {
    return { ok: false, error: 'Not allowed to manage campuses' };
  }

  const institutionId = auth.access.isCompanyRole
    ? targetInstitutionId || auth.access.tenantId
    : auth.access.tenantId;
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

  const result = await db.query(
    `UPDATE campuses
     SET is_active = $3, updated_at = NOW()
     WHERE id = $1::uuid
       AND institution_id = $2::uuid`,
    [input.campusId, institutionId, Boolean(input.isActive)]
  );
  if (!result.rowCount) return { ok: false, error: 'Campus not found' };
  return { ok: true };
}
