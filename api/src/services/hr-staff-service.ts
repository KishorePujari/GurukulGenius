import { hrFeatures } from './feature-policy.js';
import { db } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import type { TenantAccessProfile } from './tenant-access-service.js';
import { env } from '../config.js';
import fs from 'node:fs/promises';
import path from 'node:path';

const VIEW_ANY = ['hr.view', 'hr.manage'];
const MANAGE_ANY = ['hr.manage'];
const STAFF_CODE_REGEX = /^STF([0-9]+)$/i;

type StaffType = 'TEACHING' | 'NON_TEACHING';

type StaffRow = {
  id: string;
  staffCode: string;
  fullName: string;
  mobileNumber: string;
  staffType: StaffType;
  campusId: string | null;
  campusName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  designationId: string | null;
  designationName: string | null;
  roleCode: string | null;
  roleName: string | null;
  joiningDate: string | null;
  salaryGross: number;
  isActive: boolean;
  updatedAt: string | null;
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  emergencyContactName?: string | null;
  emergencyContactMobile?: string | null;
  aadhaarNumber?: string | null;
  pfNumber?: string | null;
  esiNumber?: string | null;
  panNumber?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankName?: string | null;
  bankBranch?: string | null;
  salaryBasic?: number;
  salaryDa?: number;
  salaryTa?: number;
  salaryHra?: number;
  salaryOtherAllowance?: number;
  salaryDeductionPf?: number;
  salaryDeductionOther?: number;
  experienceYears?: number;
  employmentType?: string | null;
  profilePhotoUrl?: string | null;
  locationLatitude?: number | null;
  locationLongitude?: number | null;
};

type StaffListResult =
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: StaffRow[];
    }
  | { ok: false; error: string };

type StaffLookupResult =
  | {
      ok: true;
      canManage: boolean;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      departments: Array<{ id: string; code: string; name: string }>;
      designations: Array<{ id: string; code: string; name: string }>;
      roles: Array<{ roleCode: string; roleName: string }>;
      countries: Array<{ code: string; name: string }>;
      states: Array<{ id: string; code: string; name: string; countryCode: string; countryName: string }>;
    }
  | { ok: false; error: string };

type StaffUpsertResult =
  | { ok: true; id: string; staffCode: string }
  | { ok: false; error: string };

type StaffStatusResult =
  | { ok: true }
  | { ok: false; error: string };

type StaffValidationRules = {
  requirePan: boolean;
  requireAadhaar: boolean;
  requireDob: boolean;
  requireGender: boolean;
  requireEmail: boolean;
  requireAddress: boolean;
  requireEmergencyContact: boolean;
  requireBloodGroup: boolean;
  requireBankDetails: boolean;
  requireProfilePhoto: boolean;
  payCalcMode: 'MANUAL_COMPONENTS' | 'AUTO_FROM_BASIC';
  daPercent: number;
  taPercent: number;
  hraPercent: number;
  pfDeductionPercent: number;
  panRegex: string;
  aadhaarRegex: string;
  emailRegex: string;
  maskAadhaarInUi: boolean;
  mandatoryDocs: { TEACHING: string[]; NON_TEACHING: string[] };
};

type StaffValidationResult =
  | { ok: true; canManage: boolean; rules: StaffValidationRules }
  | { ok: false; error: string };

type StaffValidationSaveResult =
  | { ok: true }
  | { ok: false; error: string };

type StaffSensitiveResult =
  | {
      ok: true;
      staff: {
        staffId: string;
        fullName: string;
        aadhaarMasked: string;
        aadhaarNumber: string | null;
        panMasked: string;
        panNumber: string | null;
        bankAccountMasked: string;
        bankAccountNumber: string | null;
      };
    }
  | { ok: false; error: string };

type StaffWorkflowResult =
  | {
      ok: true;
      canManage: boolean;
      qualifications: Array<Record<string, unknown>>;
      experiences: Array<Record<string, unknown>>;
      attendance: Record<string, unknown> | null;
      leaveBalances: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string };

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizeStaffType(value: unknown): StaffType {
  return String(value || '').trim().toUpperCase() === 'TEACHING' ? 'TEACHING' : 'NON_TEACHING';
}

function normalizeNum(value: unknown): number {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

function normalizeBool(value: unknown, fallback = true): boolean {
  if (value === undefined || value === null) return fallback;
  return Boolean(value);
}

function defaultValidationRules(): StaffValidationRules {
  return {
    requirePan: false,
    requireAadhaar: false,
    requireDob: false,
    requireGender: false,
    requireEmail: false,
    requireAddress: false,
    requireEmergencyContact: false,
    requireBloodGroup: false,
    requireBankDetails: false,
    requireProfilePhoto: false,
    payCalcMode: 'MANUAL_COMPONENTS',
    daPercent: 0,
    taPercent: 0,
    hraPercent: 0,
    pfDeductionPercent: 0,
    panRegex: '^[A-Z]{5}[0-9]{4}[A-Z]{1}$',
    aadhaarRegex: '^[0-9]{12}$',
    emailRegex: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
    maskAadhaarInUi: true,
    mandatoryDocs: { TEACHING: [], NON_TEACHING: [] }
  };
}

function safeFileStem(value: string): string {
  const raw = String(value || '').trim().toLowerCase();
  const clean = raw.replace(/[^a-z0-9._-]/g, '_').slice(0, 80);
  return clean || 'photo';
}

function detectImageExtension(mimeType: string): string {
  const mime = String(mimeType || '').toLowerCase();
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

function toDocCodes(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out = input
    .map((value) => cleanText(value).toUpperCase())
    .filter(Boolean);
  return Array.from(new Set(out));
}

function staffPiiSecret(): string {
  return cleanText(env.STUDENT_PII_SECRET) || cleanText(env.JWT_ACCESS_SECRET) || 'replace-me';
}

function maskTail(value: string, visible = 4): string {
  const raw = cleanText(value);
  if (!raw) return '';
  if (raw.length <= visible) return raw;
  return `${'X'.repeat(Math.max(0, raw.length - visible))}${raw.slice(-visible)}`;
}

function maskAadhaar(value: string): string {
  const digits = cleanText(value).replace(/\D/g, '');
  if (!digits) return '';
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

function mapEmploymentType(value: string): string | null {
  const raw = cleanText(value).toUpperCase();
  if (!raw) return null;
  if (raw === 'FULL_TIME') return 'PERMANENT';
  if (['PERMANENT', 'CONTRACT', 'PART_TIME', 'VISITING', 'INTERN'].includes(raw)) return raw;
  return null;
}

function scopeForInstitution(
  access: TenantAccessProfile,
  requestedInstitutionId?: string
): { ok: true; institutionId: string } | { ok: false; error: string } {
  const requested = cleanText(requestedInstitutionId);
  if (access.isCompanyRole) {
    const institutionId = requested || cleanText(access.tenantId);
    if (!institutionId) return { ok: false, error: 'institutionId is required' };
    return { ok: true, institutionId };
  }
  const own = cleanText(access.tenantId);
  if (!own) return { ok: false, error: 'Institution context is required' };
  if (requested && requested !== own) return { ok: false, error: 'Not authorized for institution' };
  return { ok: true, institutionId: own };
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canViewSensitiveStaffFields(access: TenantAccessProfile): boolean {
  return canManage(access);
}

async function ensureStaffInInstitution(input: {
  staffId: string;
  institutionId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const out = await db.query(
    `SELECT id::text AS id
     FROM staff
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND soft_deleted = FALSE
     LIMIT 1`,
    [cleanText(input.staffId), cleanText(input.institutionId)]
  );
  if (!out.rowCount) return { ok: false, error: 'Staff not found for institution' };
  return { ok: true };
}

async function isSelfStaffForRecord(input: {
  access: TenantAccessProfile;
  institutionId: string;
  staffId: string;
}): Promise<boolean> {
  const accountId = cleanText(input.access.accountId);
  if (!accountId) return false;
  const out = await db.query(
    `SELECT 1
     FROM auth_accounts a
     JOIN staff s
       ON s.id = $2::uuid
      AND s.institution_id = $3::uuid
      AND s.soft_deleted = FALSE
     JOIN staff_contacts sc ON sc.staff_id = s.id
     WHERE a.id = $1::uuid
       AND (sc.mobile_primary = a.mobile OR sc.mobile_lookup = contact_index(a.mobile))
     LIMIT 1`,
    [accountId, cleanText(input.staffId), cleanText(input.institutionId)]
  );
  return Boolean(out.rowCount);
}

async function resolveOwnStaffId(input: {
  access: TenantAccessProfile;
  institutionId: string;
}): Promise<string | null> {
  const accountId = cleanText(input.access.accountId);
  if (!accountId) return null;
  const out = await db.query(
    `SELECT s.id::text AS id
     FROM auth_accounts a
     JOIN staff_contacts sc ON (sc.mobile_primary = a.mobile OR sc.mobile_lookup = contact_index(a.mobile))
     JOIN staff s ON s.id = sc.staff_id
     WHERE a.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND s.soft_deleted = FALSE
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [accountId, cleanText(input.institutionId)]
  );
  return cleanText(((out.rows[0] as { id?: string } | undefined) || {}).id) || null;
}

async function ensureRoleExists(roleCode: string): Promise<string | null> {
  const code = cleanText(roleCode).toUpperCase();
  if (!code) return null;
  const out = await db.query(
    `SELECT role_code
     FROM roles
     WHERE role_code = $1
       AND is_active = TRUE
     LIMIT 1`,
    [code]
  );
  const row = (out.rows[0] as { role_code?: string } | undefined) || null;
  return row?.role_code ? String(row.role_code) : null;
}

async function nextStaffCode(institutionId: string): Promise<string> {
  const out = await db.query(
    `SELECT COALESCE(NULLIF(employee_code, ''), staff_unique_id) AS staff_code
     FROM staff
     WHERE institution_id = $1::uuid
       AND soft_deleted = FALSE
       AND COALESCE(NULLIF(employee_code, ''), staff_unique_id) ~* '^STF[0-9]+$'`,
    [institutionId]
  );
  let maxSerial = 0;
  for (const row of out.rows as Array<{ staff_code?: string }>) {
    const code = cleanText(row.staff_code);
    const match = STAFF_CODE_REGEX.exec(code);
    if (!match) continue;
    const serial = Number(match[1] || 0);
    if (Number.isFinite(serial) && serial > maxSerial) maxSerial = serial;
  }
  return `STF${String(maxSerial + 1).padStart(4, '0')}`;
}

export async function hr_staffServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'hr-staff' };
}

export async function listStaffLookups(input: {
  token: string;
  institutionId?: string;
}): Promise<StaffLookupResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: hrFeatures
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view HR staff' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;

  const institutionsPromise = resolved.access.isCompanyRole
    ? db.query(
        `SELECT id::text AS id, name
         FROM institutions
         WHERE is_active = TRUE
         ORDER BY LOWER(name) ASC
         LIMIT 200`
      )
    : db.query(
        `SELECT id::text AS id, name
         FROM institutions
         WHERE id = $1::uuid
         LIMIT 1`,
        [institutionId]
      );

  const [institutionsRes, campusesRes, departmentsRes, designationsRes, rolesRes, countriesRes, statesRes] = await Promise.all([
    institutionsPromise,
    db.query(
      `SELECT id::text AS id, name
       FROM campuses
       WHERE institution_id = $1::uuid
       ORDER BY LOWER(name) ASC`,
      [institutionId]
    ),
    db.query(
      `SELECT id::text AS id, department_code AS code, department_name AS name
       FROM product_departments
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, LOWER(department_name) ASC`,
      []
    ),
    db.query(
      `SELECT id::text AS id, designation_code AS code, designation_name AS name
       FROM product_designations
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, LOWER(designation_name) ASC`,
      []
    ),
    db.query(
      `SELECT role_code, role_name
       FROM roles
       WHERE is_active = TRUE
       ORDER BY LOWER(role_name) ASC`,
      []
    ),
    db.query(
      `SELECT country_code AS code, country_name AS name
       FROM product_countries
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, LOWER(country_name) ASC`,
      []
    ),
    db.query(
      `SELECT
         s.id::text AS id,
         s.state_code AS code,
         s.state_name AS name,
         s.country_code,
         c.country_name
       FROM product_states s
       JOIN product_countries c ON c.country_code = s.country_code
       WHERE s.is_active = TRUE
         AND c.is_active = TRUE
       ORDER BY s.country_code ASC, s.sort_order ASC, LOWER(s.state_name) ASC`,
      []
    )
  ]);

  return {
    ok: true,
    canManage: canManage(resolved.access),
    institutions: (institutionsRes.rows as Array<{ id?: string; name?: string }>).map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || '')
    })),
    campuses: (campusesRes.rows as Array<{ id?: string; name?: string }>).map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || '')
    })),
    departments: (departmentsRes.rows as Array<{ id?: string; code?: string; name?: string }>).map((row) => ({
      id: String(row.id || ''),
      code: String(row.code || ''),
      name: String(row.name || '')
    })),
    designations: (designationsRes.rows as Array<{ id?: string; code?: string; name?: string }>).map((row) => ({
      id: String(row.id || ''),
      code: String(row.code || ''),
      name: String(row.name || '')
    })),
    roles: (rolesRes.rows as Array<{ role_code?: string; role_name?: string }>).map((row) => ({
      roleCode: String(row.role_code || ''),
      roleName: String(row.role_name || '')
    })),
    countries: (countriesRes.rows as Array<{ code?: string; name?: string }>).map((row) => ({
      code: String(row.code || ''),
      name: String(row.name || '')
    })),
    states: (statesRes.rows as Array<{ id?: string; code?: string; name?: string; country_code?: string; country_name?: string }>).map((row) => ({
      id: String(row.id || ''),
      code: String(row.code || ''),
      name: String(row.name || ''),
      countryCode: String(row.country_code || ''),
      countryName: String(row.country_name || '')
    }))
  };
}

export async function listStaffProfiles(input: {
  token: string;
  institutionId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  campusId?: string;
  staffType?: string;
  isActive?: boolean;
  archived?: boolean;
  roleCode?: string;
  sortBy?: string;
  sortDir?: string;
}): Promise<StaffListResult> {
  const resolved = await resolveTenantAccessFromToken({
    targetCampusId: input.campusId,
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view HR staff' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(5, Math.min(100, Number(input.pageSize || 10)));
  const offset = (page - 1) * pageSize;
  const search = cleanText(input.search).toLowerCase();
  const campusId = cleanText(input.campusId);
  const staffType = cleanText(input.staffType).toUpperCase();
  const roleCode = cleanText(input.roleCode).toUpperCase();
  const sortDir = cleanText(input.sortDir).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const sortMap: Record<string, string> = {
    CODE: 'staff_code',
    NAME: 's.full_name',
    MOBILE: 'sc.mobile_primary',
    TYPE: 'se.staff_category',
    CAMPUS: 'c.name',
    DEPARTMENT: 'pd.department_name',
    DESIGNATION: 'pg.designation_name',
    SERVICE: 'se.joining_date',
    ACTIVE: 's.is_active',
    UPDATED_AT: 's.updated_at'
  };
  const sortByKey = cleanText(input.sortBy).toUpperCase() || 'NAME';
  const sortBy = sortMap[sortByKey] || 's.full_name';

  const where: string[] = ['s.institution_id = $1::uuid'];
  const params: unknown[] = [scoped.institutionId];

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    where.push(
      `(LOWER(COALESCE(s.employee_code, s.staff_unique_id, '')) LIKE $${idx}
        OR LOWER(COALESCE(s.full_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(sc.mobile_primary, '')) LIKE $${idx}
        OR LOWER(COALESCE(pd.department_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(pg.designation_name, '')) LIKE $${idx})`
    );
  }
  if (campusId) {
    params.push(campusId);
    where.push(`s.primary_campus_id = $${params.length}::uuid`);
  }
  if (staffType === 'TEACHING' || staffType === 'NON_TEACHING') {
    params.push(staffType);
    where.push(`se.staff_category = $${params.length}`);
  }
  if (typeof input.isActive === 'boolean') {
    params.push(input.isActive);
    where.push(`s.is_active = $${params.length}`);
  }
  if (input.archived === true) {
    where.push('s.soft_deleted = TRUE');
  } else {
    where.push('s.soft_deleted = FALSE');
  }
  if (roleCode) {
    params.push(roleCode);
    where.push(`se.role_code = $${params.length}`);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM staff s
     LEFT JOIN staff_contacts sc ON sc.staff_id = s.id
     LEFT JOIN staff_employment se ON se.staff_id = s.id
     LEFT JOIN campuses c ON c.id = s.primary_campus_id
     LEFT JOIN product_departments pd ON pd.id = se.department_id
     LEFT JOIN product_designations pg ON pg.id = se.designation_id
     ${whereSql}`,
    params
  );
  const total = Number(((countRes.rows[0] as { total?: number } | undefined)?.total) || 0);

  const listParams = [...params, pageSize, offset];
  const listRes = await db.query(
    `SELECT
       s.id::text AS id,
       COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
       s.full_name,
       sc.mobile_primary AS mobile_number,
       se.staff_category AS staff_type,
       s.primary_campus_id::text AS campus_id,
       c.name AS campus_name,
       se.department_id::text AS department_id,
       pd.department_name,
       se.designation_id::text AS designation_id,
       pg.designation_name,
       se.role_code,
       COALESCE(r.role_name, se.role_code) AS role_name,
       se.joining_date::text AS joining_date,
       s.first_name,
       s.middle_name,
       s.last_name,
       s.date_of_birth::text AS date_of_birth,
       s.gender,
       sc.email_official AS email,
       sc.current_address_line1 AS address_line1,
       sc.current_address_line2 AS address_line2,
       sc.current_city AS city,
       sc.current_state AS state,
       sc.current_pincode AS postal_code,
       sc.current_country AS country,
       sc.emergency_contact_name,
       sc.emergency_contact_phone AS emergency_contact_mobile,
       sgi.aadhaar_masked AS aadhaar_number,
       ps.pf_uan AS pf_number,
       ps.esi_number,
       sgi.pan_masked AS pan_number,
       sbd.account_holder_name AS bank_account_name,
       sbd.account_number_masked AS bank_account_number,
       sbd.ifsc_code AS bank_ifsc,
       sbd.bank_name,
       sbd.branch_name AS bank_branch,
       ps.basic_pay AS salary_basic,
       ps.da_amount AS salary_da,
       ps.ta_amount AS salary_ta,
       ps.hra_amount AS salary_hra,
       ps.other_allowances AS salary_other_allowance,
       ps.loan_deduction_amount AS salary_deduction_pf,
       ps.other_deduction_amount AS salary_deduction_other,
       se.total_experience_years AS experience_years,
       se.employment_type,
       s.profile_photo_url,
       NULL::numeric AS location_latitude,
       NULL::numeric AS location_longitude,
       (COALESCE(ps.basic_pay, 0) + COALESCE(ps.da_amount, 0) + COALESCE(ps.ta_amount, 0) + COALESCE(ps.hra_amount, 0) + COALESCE(ps.other_allowances, 0))::numeric(12,2) AS salary_gross,
       s.is_active,
       s.updated_at::text AS updated_at
     FROM staff s
     LEFT JOIN staff_contacts sc ON sc.staff_id = s.id
     LEFT JOIN staff_government_ids sgi ON sgi.staff_id = s.id
     LEFT JOIN staff_employment se ON se.staff_id = s.id
     LEFT JOIN staff_payroll_structure ps ON ps.staff_id = s.id
     LEFT JOIN staff_bank_details sbd ON sbd.staff_id = s.id
     LEFT JOIN campuses c ON c.id = s.primary_campus_id
     LEFT JOIN product_departments pd ON pd.id = se.department_id
     LEFT JOIN product_designations pg ON pg.id = se.designation_id
     LEFT JOIN roles r ON r.role_code = se.role_code
     ${whereSql}
     ORDER BY ${sortBy} ${sortDir}, COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) ASC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: (listRes.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id || ''),
      staffCode: String(row.staff_code || ''),
      fullName: String(row.full_name || ''),
      mobileNumber: String(row.mobile_number || ''),
      staffType: normalizeStaffType(row.staff_type),
      campusId: row.campus_id ? String(row.campus_id) : null,
      campusName: row.campus_name ? String(row.campus_name) : null,
      departmentId: row.department_id ? String(row.department_id) : null,
      departmentName: row.department_name ? String(row.department_name) : null,
      designationId: row.designation_id ? String(row.designation_id) : null,
      designationName: row.designation_name ? String(row.designation_name) : null,
      roleCode: row.role_code ? String(row.role_code) : null,
      roleName: row.role_name ? String(row.role_name) : null,
      joiningDate: row.joining_date ? String(row.joining_date) : null,
      salaryGross: normalizeNum(row.salary_gross),
      isActive: Boolean(row.is_active),
      updatedAt: row.updated_at ? String(row.updated_at) : null
      ,
      firstName: row.first_name ? String(row.first_name) : null,
      middleName: row.middle_name ? String(row.middle_name) : null,
      lastName: row.last_name ? String(row.last_name) : null,
      dateOfBirth: row.date_of_birth ? String(row.date_of_birth) : null,
      gender: row.gender ? String(row.gender) : null,
      email: row.email ? String(row.email) : null,
      addressLine1: row.address_line1 ? String(row.address_line1) : null,
      addressLine2: row.address_line2 ? String(row.address_line2) : null,
      city: row.city ? String(row.city) : null,
      state: row.state ? String(row.state) : null,
      postalCode: row.postal_code ? String(row.postal_code) : null,
      country: row.country ? String(row.country) : null,
      emergencyContactName: row.emergency_contact_name ? String(row.emergency_contact_name) : null,
      emergencyContactMobile: row.emergency_contact_mobile ? String(row.emergency_contact_mobile) : null,
      aadhaarNumber: row.aadhaar_number ? String(row.aadhaar_number) : null,
      pfNumber: row.pf_number ? String(row.pf_number) : null,
      esiNumber: row.esi_number ? String(row.esi_number) : null,
      panNumber: row.pan_number ? String(row.pan_number) : null,
      bankAccountName: row.bank_account_name ? String(row.bank_account_name) : null,
      bankAccountNumber: row.bank_account_number ? String(row.bank_account_number) : null,
      bankIfsc: row.bank_ifsc ? String(row.bank_ifsc) : null,
      bankName: row.bank_name ? String(row.bank_name) : null,
      bankBranch: row.bank_branch ? String(row.bank_branch) : null,
      salaryBasic: normalizeNum(row.salary_basic),
      salaryDa: normalizeNum(row.salary_da),
      salaryTa: normalizeNum(row.salary_ta),
      salaryHra: normalizeNum(row.salary_hra),
      salaryOtherAllowance: normalizeNum(row.salary_other_allowance),
      salaryDeductionPf: normalizeNum(row.salary_deduction_pf),
      salaryDeductionOther: normalizeNum(row.salary_deduction_other),
      experienceYears: normalizeNum(row.experience_years),
      employmentType: row.employment_type ? String(row.employment_type) : null,
      profilePhotoUrl: row.profile_photo_url ? String(row.profile_photo_url) : null,
      locationLatitude: row.location_latitude === null || row.location_latitude === undefined ? null : Number(row.location_latitude),
      locationLongitude: row.location_longitude === null || row.location_longitude === undefined ? null : Number(row.location_longitude)
    }))
  };
}

export async function upsertStaffProfile(input: {
  token: string;
  institutionId?: string;
  staffId?: string;
  staffCode?: string;
  mobileNumber: string;
  firstName: string;
  middleName?: string;
  lastName?: string;
  staffType?: string;
  campusId?: string;
  employmentType?: string;
  departmentId?: string;
  designationId?: string;
  roleCode?: string;
  joiningDate?: string;
  experienceYears?: number;
  dateOfBirth?: string;
  gender?: string;
  email?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  emergencyContactName?: string;
  emergencyContactMobile?: string;
  aadhaarNumber?: string;
  pfNumber?: string;
  esiNumber?: string;
  panNumber?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankName?: string;
  bankBranch?: string;
  profilePhotoUrl?: string;
  locationLatitude?: number;
  locationLongitude?: number;
  salaryBasic?: number;
  salaryDa?: number;
  salaryTa?: number;
  salaryHra?: number;
  salaryOtherAllowance?: number;
  salaryDeductionPf?: number;
  salaryDeductionOther?: number;
  isActive?: boolean;
}): Promise<StaffUpsertResult> {
  const resolved = await resolveTenantAccessFromToken({
    targetCampusId: input.campusId,
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;

  const staffId = cleanText(input.staffId);
  const mobileNumber = cleanText(input.mobileNumber);
  const firstName = cleanText(input.firstName);
  const middleName = cleanText(input.middleName);
  const lastName = cleanText(input.lastName);
  const fullName = [firstName, middleName, lastName].filter(Boolean).join(' ');
  const keepContact = Boolean(staffId && /^\*{6}\d{4}$/.test(mobileNumber));
  if (!keepContact && !/^\d{10}$/.test(mobileNumber)) return { ok: false, error: 'Valid 10-digit mobileNumber is required' };
  if (!firstName) return { ok: false, error: 'firstName is required' };

  if (cleanText(input.campusId)) {
    const campusCheck = await db.query(
      `SELECT id::text AS id
       FROM campuses
       WHERE id = $1::uuid
         AND institution_id = $2::uuid`,
      [cleanText(input.campusId), institutionId]
    );
    if (!campusCheck.rows.length) return { ok: false, error: 'Invalid campusId for institution' };
  }

  const normalizedRoleCode = await ensureRoleExists(cleanText(input.roleCode));
  const staffType = normalizeStaffType(input.staffType);
  const roleCode = normalizedRoleCode || (staffType === 'TEACHING' ? 'TEACHER' : 'USER');

  let staffCode = cleanText(input.staffCode).toUpperCase();
  if (!staffCode) {
    if (staffId) {
      const oldCode = await db.query(
        `SELECT COALESCE(NULLIF(employee_code, ''), staff_unique_id) AS staff_code
         FROM staff
         WHERE id = $1::uuid
           AND institution_id = $2::uuid
           AND soft_deleted = FALSE
         LIMIT 1`,
        [staffId, institutionId]
      );
      staffCode = cleanText((oldCode.rows[0] as { staff_code?: string } | undefined)?.staff_code);
    }
    if (!staffCode) staffCode = await nextStaffCode(institutionId);
  }

  const payload = {
    staffCode,
    institutionId,
    campusId: cleanText(input.campusId) || null,
    mobileNumber,
    firstName,
    middleName: middleName || null,
    lastName: lastName || null,
    fullName,
    staffType,
    employmentType: cleanText(input.employmentType) || null,
    departmentId: cleanText(input.departmentId) || null,
    designationId: cleanText(input.designationId) || null,
    roleCode,
    joiningDate: cleanText(input.joiningDate) || null,
    experienceYears: normalizeNum(input.experienceYears || 0),
    dateOfBirth: cleanText(input.dateOfBirth) || null,
    gender: cleanText(input.gender).toUpperCase() || null,
    email: cleanText(input.email) || null,
    addressLine1: cleanText(input.addressLine1) || null,
    addressLine2: cleanText(input.addressLine2) || null,
    city: cleanText(input.city) || null,
    state: cleanText(input.state) || null,
    postalCode: cleanText(input.postalCode) || null,
    country: cleanText(input.country) || null,
    emergencyContactName: cleanText(input.emergencyContactName) || null,
    emergencyContactMobile: cleanText(input.emergencyContactMobile) || null,
    aadhaarNumber: cleanText(input.aadhaarNumber) || null,
    pfNumber: cleanText(input.pfNumber) || null,
    esiNumber: cleanText(input.esiNumber) || null,
    panNumber: cleanText(input.panNumber) || null,
    bankAccountName: cleanText(input.bankAccountName) || null,
    bankAccountNumber: cleanText(input.bankAccountNumber) || null,
    bankIfsc: cleanText(input.bankIfsc) || null,
    bankName: cleanText(input.bankName) || null,
    bankBranch: cleanText(input.bankBranch) || null,
    profilePhotoUrl: cleanText(input.profilePhotoUrl) || null,
    locationLatitude:
      input.locationLatitude === undefined || input.locationLatitude === null
        ? null
        : normalizeNum(input.locationLatitude),
    locationLongitude:
      input.locationLongitude === undefined || input.locationLongitude === null
        ? null
        : normalizeNum(input.locationLongitude),
    salaryBasic: normalizeNum(input.salaryBasic || 0),
    salaryDa: normalizeNum(input.salaryDa || 0),
    salaryTa: normalizeNum(input.salaryTa || 0),
    salaryHra: normalizeNum(input.salaryHra || 0),
    salaryOtherAllowance: normalizeNum(input.salaryOtherAllowance || 0),
    salaryDeductionPf: normalizeNum(input.salaryDeductionPf || 0),
    salaryDeductionOther: normalizeNum(input.salaryDeductionOther || 0),
    isActive: normalizeBool(input.isActive, true),
    updatedBy: resolved.access.accountId
  };

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    let persistedStaffId = staffId;
    let persistedStaffCode = payload.staffCode;
    if (staffId) {
      const out = await client.query(
        `UPDATE staff
         SET primary_campus_id = NULLIF($1, '')::uuid,
             employee_code = $2,
             first_name = $3,
             middle_name = $4,
             last_name = $5,
             full_name = $6,
             gender = $7,
             date_of_birth = NULLIF($8, '')::date,
             nationality = $9,
             profile_photo_url = COALESCE(NULLIF($10, ''), profile_photo_url),
             is_active = $11,
             soft_deleted = FALSE,
             updated_by = NULLIF($12, '')::uuid,
             updated_at = NOW()
         WHERE id = $13::uuid
           AND institution_id = $14::uuid
           AND soft_deleted = FALSE
         RETURNING id::text AS id, COALESCE(NULLIF(employee_code, ''), staff_unique_id) AS staff_code`,
        [
          payload.campusId,
          payload.staffCode,
          payload.firstName,
          payload.middleName,
          payload.lastName,
          payload.fullName,
          payload.gender,
          payload.dateOfBirth,
          payload.country,
          payload.profilePhotoUrl,
          payload.isActive,
          payload.updatedBy,
          staffId,
          institutionId
        ]
      );
      const row = (out.rows[0] as { id?: string; staff_code?: string } | undefined) || null;
      if (!row?.id) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'Staff not found for update' };
      }
      persistedStaffId = String(row.id);
      persistedStaffCode = cleanText(row.staff_code) || payload.staffCode;
    } else {
      const out = await client.query(
        `INSERT INTO staff (
          institution_id, primary_campus_id, staff_unique_id, employee_code,
          first_name, middle_name, last_name, full_name, gender, date_of_birth,
          nationality, profile_photo_url, is_active, soft_deleted, created_by, updated_by
        ) VALUES (
          $1::uuid, NULLIF($2, '')::uuid, $3, $4,
          $5, $6, $7, $8, $9, NULLIF($10, '')::date,
          $11, $12, $13, FALSE, NULLIF($14, '')::uuid, NULLIF($14, '')::uuid
        )
        RETURNING id::text AS id, COALESCE(NULLIF(employee_code, ''), staff_unique_id) AS staff_code`,
        [
          payload.institutionId,
          payload.campusId,
          payload.staffCode,
          payload.staffCode,
          payload.firstName,
          payload.middleName,
          payload.lastName,
          payload.fullName,
          payload.gender,
          payload.dateOfBirth,
          payload.country,
          payload.profilePhotoUrl,
          payload.isActive,
          payload.updatedBy
        ]
      );
      const row = (out.rows[0] as { id?: string; staff_code?: string } | undefined) || null;
      if (!row?.id) {
        await client.query('ROLLBACK');
        return { ok: false, error: 'Failed to create staff profile' };
      }
      persistedStaffId = String(row.id);
      persistedStaffCode = cleanText(row.staff_code) || payload.staffCode;
    }

    await client.query(
      `INSERT INTO staff_contacts (
        staff_id, mobile_primary, email_official,
        current_address_line1, current_address_line2, current_city, current_state, current_pincode, current_country,
        emergency_contact_name, emergency_contact_phone, updated_by
      ) VALUES (
        $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NULLIF($12, '')::uuid
      )
      ON CONFLICT (staff_id) DO UPDATE
      SET mobile_primary = CASE WHEN $13 THEN staff_contacts.mobile_primary ELSE EXCLUDED.mobile_primary END,
          imported_mobile = CASE WHEN $13 THEN staff_contacts.imported_mobile END,
          mobile_lookup = CASE WHEN $13 THEN staff_contacts.mobile_lookup END,
          email_official = EXCLUDED.email_official,
          current_address_line1 = EXCLUDED.current_address_line1,
          current_address_line2 = EXCLUDED.current_address_line2,
          current_city = EXCLUDED.current_city,
          current_state = EXCLUDED.current_state,
          current_pincode = EXCLUDED.current_pincode,
          current_country = EXCLUDED.current_country,
          emergency_contact_name = EXCLUDED.emergency_contact_name,
          emergency_contact_phone = EXCLUDED.emergency_contact_phone,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()`,
      [
        persistedStaffId,
        payload.mobileNumber,
        payload.email,
        payload.addressLine1,
        payload.addressLine2,
        payload.city,
        payload.state,
        payload.postalCode,
        payload.country,
        payload.emergencyContactName,
        payload.emergencyContactMobile,
        payload.updatedBy,
        keepContact
      ]
    );

    await client.query(
      `INSERT INTO staff_government_ids (
        staff_id, aadhaar_encrypted, aadhaar_masked, pan_encrypted, pan_masked, updated_by
      ) VALUES (
        $1::uuid,
        CASE WHEN NULLIF($2, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($2, $6) END,
        CASE WHEN NULLIF($2, '') IS NULL THEN NULL ELSE $3 END,
        CASE WHEN NULLIF($4, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($4, $6) END,
        CASE WHEN NULLIF($4, '') IS NULL THEN NULL ELSE $5 END,
        NULLIF($7, '')::uuid
      )
      ON CONFLICT (staff_id) DO UPDATE
      SET aadhaar_encrypted = COALESCE(EXCLUDED.aadhaar_encrypted, staff_government_ids.aadhaar_encrypted),
          aadhaar_masked = COALESCE(EXCLUDED.aadhaar_masked, staff_government_ids.aadhaar_masked),
          pan_encrypted = COALESCE(EXCLUDED.pan_encrypted, staff_government_ids.pan_encrypted),
          pan_masked = COALESCE(EXCLUDED.pan_masked, staff_government_ids.pan_masked),
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()`,
      [
        persistedStaffId,
        payload.aadhaarNumber,
        payload.aadhaarNumber ? maskAadhaar(payload.aadhaarNumber) : null,
        payload.panNumber,
        payload.panNumber ? maskTail(payload.panNumber.toUpperCase(), 4) : null,
        staffPiiSecret(),
        payload.updatedBy
      ]
    );

    await client.query(
      `INSERT INTO staff_employment (
        staff_id, employment_type, staff_category, designation_id, department_id, role_code,
        joining_date, total_experience_years, employment_status, updated_by
      ) VALUES (
        $1::uuid, $2, $3, NULLIF($4, '')::uuid, NULLIF($5, '')::uuid, NULLIF($6, ''),
        NULLIF($7, '')::date, $8, $9, NULLIF($10, '')::uuid
      )
      ON CONFLICT (staff_id) DO UPDATE
      SET employment_type = EXCLUDED.employment_type,
          staff_category = EXCLUDED.staff_category,
          designation_id = EXCLUDED.designation_id,
          department_id = EXCLUDED.department_id,
          role_code = EXCLUDED.role_code,
          joining_date = EXCLUDED.joining_date,
          total_experience_years = EXCLUDED.total_experience_years,
          employment_status = EXCLUDED.employment_status,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()`,
      [
        persistedStaffId,
        mapEmploymentType(payload.employmentType || ''),
        payload.staffType,
        payload.designationId,
        payload.departmentId,
        payload.roleCode,
        payload.joiningDate,
        payload.experienceYears,
        payload.isActive ? 'ACTIVE' : 'RESIGNED',
        payload.updatedBy
      ]
    );

    if (payload.campusId) {
      await client.query(
        `UPDATE staff_campus_assignments
         SET is_primary = FALSE,
             updated_by = NULLIF($2, '')::uuid,
             updated_at = NOW()
         WHERE staff_id = $1::uuid`,
        [persistedStaffId, payload.updatedBy]
      );
      await client.query(
        `INSERT INTO staff_campus_assignments (
          staff_id, campus_id, is_primary, is_active, updated_by
        ) VALUES (
          $1::uuid, $2::uuid, TRUE, TRUE, NULLIF($3, '')::uuid
        )
        ON CONFLICT (staff_id, campus_id) DO UPDATE
        SET is_primary = TRUE,
            is_active = TRUE,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()`,
        [persistedStaffId, payload.campusId, payload.updatedBy]
      );
    }

    await client.query(
      `INSERT INTO staff_payroll_structure (
        staff_id, payroll_enabled, salary_type, pay_frequency,
        basic_pay, da_amount, ta_amount, hra_amount, other_allowances,
        loan_deduction_amount, other_deduction_amount, pf_uan, esi_number, updated_by
      ) VALUES (
        $1::uuid, TRUE, 'MONTHLY', 'MONTHLY',
        $2, $3, $4, $5, $6,
        $7, $8, $9, $10, NULLIF($11, '')::uuid
      )
      ON CONFLICT (staff_id) DO UPDATE
      SET basic_pay = EXCLUDED.basic_pay,
          da_amount = EXCLUDED.da_amount,
          ta_amount = EXCLUDED.ta_amount,
          hra_amount = EXCLUDED.hra_amount,
          other_allowances = EXCLUDED.other_allowances,
          loan_deduction_amount = EXCLUDED.loan_deduction_amount,
          other_deduction_amount = EXCLUDED.other_deduction_amount,
          pf_uan = COALESCE(NULLIF(EXCLUDED.pf_uan, ''), staff_payroll_structure.pf_uan),
          esi_number = COALESCE(NULLIF(EXCLUDED.esi_number, ''), staff_payroll_structure.esi_number),
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()`,
      [
        persistedStaffId,
        payload.salaryBasic,
        payload.salaryDa,
        payload.salaryTa,
        payload.salaryHra,
        payload.salaryOtherAllowance,
        payload.salaryDeductionPf,
        payload.salaryDeductionOther,
        payload.pfNumber,
        payload.esiNumber,
        payload.updatedBy
      ]
    );

    await client.query(
      `INSERT INTO staff_bank_details (
        staff_id, account_holder_name, bank_name, account_number_encrypted, account_number_masked,
        ifsc_code, branch_name, updated_by
      ) VALUES (
        $1::uuid, $2, $3,
        CASE WHEN NULLIF($4, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($4, $8) END,
        CASE WHEN NULLIF($4, '') IS NULL THEN NULL ELSE $5 END,
        $6, $7, NULLIF($9, '')::uuid
      )
      ON CONFLICT (staff_id) DO UPDATE
      SET account_holder_name = EXCLUDED.account_holder_name,
          bank_name = EXCLUDED.bank_name,
          account_number_encrypted = COALESCE(EXCLUDED.account_number_encrypted, staff_bank_details.account_number_encrypted),
          account_number_masked = COALESCE(EXCLUDED.account_number_masked, staff_bank_details.account_number_masked),
          ifsc_code = EXCLUDED.ifsc_code,
          branch_name = EXCLUDED.branch_name,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()`,
      [
        persistedStaffId,
        payload.bankAccountName,
        payload.bankName,
        payload.bankAccountNumber,
        payload.bankAccountNumber ? maskTail(payload.bankAccountNumber, 4) : null,
        payload.bankIfsc,
        payload.bankBranch,
        staffPiiSecret(),
        payload.updatedBy
      ]
    );

    await client.query('COMMIT');
    return { ok: true, id: persistedStaffId, staffCode: persistedStaffCode };
  } catch (_err) {
    await client.query('ROLLBACK');
    throw _err;
  } finally {
    client.release();
  }
}

export async function setStaffActive(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  isActive: boolean;
}): Promise<StaffStatusResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const out = await db.query(
    `UPDATE staff
     SET is_active = $1,
         updated_by = NULLIF($2, '')::uuid,
         updated_at = NOW()
     WHERE id = $3::uuid
       AND institution_id = $4::uuid
       AND soft_deleted = FALSE
     RETURNING id::text AS id`,
    [Boolean(input.isActive), resolved.access.accountId, cleanText(input.staffId), scoped.institutionId]
  );
  const row = (out.rows[0] as { id?: string } | undefined) || null;
  if (!row?.id) return { ok: false, error: 'Staff not found for status update' };
  await db.query(
    `UPDATE staff_employment
     SET employment_status = CASE WHEN $1 THEN 'ACTIVE' ELSE 'RESIGNED' END,
         updated_by = NULLIF($2, '')::uuid,
         updated_at = NOW()
     WHERE staff_id = $3::uuid`,
    [Boolean(input.isActive), resolved.access.accountId, cleanText(input.staffId)]
  );
  return { ok: true };
}

export async function archiveStaffProfile(input: {
  token: string;
  institutionId?: string;
  staffId: string;
}): Promise<StaffStatusResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const out = await db.query(
    `UPDATE staff
     SET soft_deleted = TRUE,
         is_active = FALSE,
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE id = $2::uuid
       AND institution_id = $3::uuid
       AND soft_deleted = FALSE
     RETURNING id::text AS id`,
    [resolved.access.accountId, cleanText(input.staffId), scoped.institutionId]
  );
  const row = (out.rows[0] as { id?: string } | undefined) || null;
  if (!row?.id) return { ok: false, error: 'Staff not found for archive' };
  await db.query(
    `UPDATE staff_employment
     SET employment_status = 'RESIGNED',
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE staff_id = $2::uuid`,
    [resolved.access.accountId, cleanText(input.staffId)]
  );
  return { ok: true };
}

export async function restoreStaffProfile(input: {
  token: string;
  institutionId?: string;
  staffId: string;
}): Promise<StaffStatusResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const out = await db.query(
    `UPDATE staff
     SET soft_deleted = FALSE,
         is_active = TRUE,
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE id = $2::uuid
       AND institution_id = $3::uuid
     RETURNING id::text AS id`,
    [resolved.access.accountId, cleanText(input.staffId), scoped.institutionId]
  );
  const row = (out.rows[0] as { id?: string } | undefined) || null;
  if (!row?.id) return { ok: false, error: 'Staff not found for restore' };
  await db.query(
    `UPDATE staff_employment
     SET employment_status = 'ACTIVE',
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE staff_id = $2::uuid`,
    [resolved.access.accountId, cleanText(input.staffId)]
  );
  return { ok: true };
}

export async function getStaffWorkflow(input: {
  token: string;
  institutionId?: string;
  staffId: string;
}): Promise<StaffWorkflowResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view HR staff' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const staffId = cleanText(input.staffId);
  if (!staffId) return { ok: false, error: 'staffId is required' };
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;

  const [qRes, eRes, aRes, lRes] = await Promise.all([
    db.query(
      `SELECT id::text AS id, qualification_name, degree_name, institution_name, completion_year, percentage_or_cgpa,
              teacher_training, certification_name, is_highest, document_url, is_active, approval_status, locked_by_admin, rejection_reason, updated_at::text AS updated_at
       FROM staff_qualifications
       WHERE staff_id = $1::uuid
         AND is_active = TRUE
       ORDER BY is_highest DESC, completion_year DESC NULLS LAST, updated_at DESC`,
      [staffId]
    ),
    db.query(
      `SELECT id::text AS id, employer_name, role_name, start_date::text AS start_date, end_date::text AS end_date,
              notes, is_active, approval_status, locked_by_admin, rejection_reason, updated_at::text AS updated_at
       FROM staff_experience_history
       WHERE staff_id = $1::uuid
         AND is_active = TRUE
       ORDER BY COALESCE(end_date, CURRENT_DATE) DESC, start_date DESC NULLS LAST`,
      [staffId]
    ),
    db.query(
      `SELECT id::text AS id, attendance_mode, shift_start_time::text AS shift_start_time, shift_end_time::text AS shift_end_time,
              weekly_off_pattern, late_mark_rules, overtime_allowed
       FROM staff_attendance_settings
       WHERE staff_id = $1::uuid
       LIMIT 1`,
      [staffId]
    ),
    db.query(
      `SELECT DISTINCT ON (leave_type) id::text AS id, leave_type, balance_days, carry_forward_days, as_of_date::text AS as_of_date, updated_at::text AS updated_at
       FROM staff_leave_balance
       WHERE staff_id = $1::uuid
       ORDER BY leave_type ASC, as_of_date DESC, updated_at DESC`,
      [staffId]
    )
  ]);

  return {
    ok: true,
    canManage: canManage(resolved.access),
    qualifications: (qRes.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id || ''),
      qualificationName: String(row.qualification_name || ''),
      degreeName: String(row.degree_name || ''),
      institutionName: String(row.institution_name || ''),
      completionYear: row.completion_year === null || row.completion_year === undefined ? null : Number(row.completion_year),
      percentageOrCgpa: String(row.percentage_or_cgpa || ''),
      teacherTraining: String(row.teacher_training || ''),
      certificationName: String(row.certification_name || ''),
      isHighest: Boolean(row.is_highest),
      documentUrl: String(row.document_url || ''),
      isActive: Boolean(row.is_active),
      approvalStatus: String(row.approval_status || ''),
      lockedByAdmin: Boolean(row.locked_by_admin),
      rejectionReason: String(row.rejection_reason || ''),
      updatedAt: String(row.updated_at || '')
    })),
    experiences: (eRes.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id || ''),
      employerName: String(row.employer_name || ''),
      roleName: String(row.role_name || ''),
      startDate: String(row.start_date || ''),
      endDate: String(row.end_date || ''),
      notes: String(row.notes || ''),
      isActive: Boolean(row.is_active),
      approvalStatus: String(row.approval_status || ''),
      lockedByAdmin: Boolean(row.locked_by_admin),
      rejectionReason: String(row.rejection_reason || ''),
      updatedAt: String(row.updated_at || '')
    })),
    attendance: ((aRes.rows[0] as Record<string, unknown> | undefined) || null)
      ? {
          id: String((aRes.rows[0] as Record<string, unknown>).id || ''),
          attendanceMode: String((aRes.rows[0] as Record<string, unknown>).attendance_mode || ''),
          shiftStartTime: String((aRes.rows[0] as Record<string, unknown>).shift_start_time || ''),
          shiftEndTime: String((aRes.rows[0] as Record<string, unknown>).shift_end_time || ''),
          weeklyOffPattern: String((aRes.rows[0] as Record<string, unknown>).weekly_off_pattern || ''),
          lateMarkRules: String((aRes.rows[0] as Record<string, unknown>).late_mark_rules || ''),
          overtimeAllowed: Boolean((aRes.rows[0] as Record<string, unknown>).overtime_allowed)
        }
      : null,
    leaveBalances: (lRes.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id || ''),
      leaveType: String(row.leave_type || ''),
      balanceDays: Number(row.balance_days || 0),
      carryForwardDays: Number(row.carry_forward_days || 0),
      asOfDate: String(row.as_of_date || ''),
      updatedAt: String(row.updated_at || '')
    }))
  };
}

export async function upsertStaffQualification(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  id?: string;
  qualificationName?: string;
  degreeName?: string;
  institutionName?: string;
  completionYear?: number;
  percentageOrCgpa?: string;
  teacherTraining?: string;
  certificationName?: string;
  isHighest?: boolean;
  documentUrl?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const staffId = cleanText(input.staffId);
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;
  const canManageNow = canManage(resolved.access);
  const isSelf = canManageNow
    ? false
    : await isSelfStaffForRecord({ access: resolved.access, institutionId: scoped.institutionId, staffId });
  if (!canManageNow && !isSelf) return { ok: false, error: 'Not authorized to manage staff' };

  const id = cleanText(input.id);
  if (!canManageNow) {
    await db.query(
      `INSERT INTO staff_qualification_change_requests (
        staff_id, qualification_id, action_type, payload, status, requested_by_account_id, is_active
      ) VALUES (
        $1::uuid, NULLIF($2, '')::uuid, 'UPSERT',
        jsonb_build_object(
          'qualificationName', NULLIF($3, ''),
          'degreeName', NULLIF($4, ''),
          'institutionName', NULLIF($5, ''),
          'completionYear', $6,
          'percentageOrCgpa', NULLIF($7, ''),
          'teacherTraining', NULLIF($8, ''),
          'certificationName', NULLIF($9, ''),
          'isHighest', $10,
          'documentUrl', NULLIF($11, '')
        ),
        'PENDING',
        NULLIF($12, '')::uuid,
        TRUE
      )`,
      [
        staffId,
        id,
        cleanText(input.qualificationName),
        cleanText(input.degreeName),
        cleanText(input.institutionName),
        input.completionYear === undefined || input.completionYear === null ? null : Number(input.completionYear),
        cleanText(input.percentageOrCgpa),
        cleanText(input.teacherTraining),
        cleanText(input.certificationName),
        Boolean(input.isHighest),
        cleanText(input.documentUrl),
        cleanText(resolved.access.accountId)
      ]
    );
    return { ok: true };
  }

  if (id) {
    const lockRes = await db.query(
      `SELECT locked_by_admin
       FROM staff_qualifications
       WHERE id = $1::uuid
         AND staff_id = $2::uuid
       LIMIT 1`,
      [id, staffId]
    );
    const isLocked = Boolean(((lockRes.rows[0] as { locked_by_admin?: boolean } | undefined) || {}).locked_by_admin);
    if (isLocked && !canManageNow) return { ok: false, error: 'Qualification is locked by admin' };
    await db.query(
      `UPDATE staff_qualifications
       SET qualification_name = NULLIF($2, ''),
           degree_name = NULLIF($3, ''),
           institution_name = NULLIF($4, ''),
           completion_year = $5,
           percentage_or_cgpa = NULLIF($6, ''),
           teacher_training = NULLIF($7, ''),
           certification_name = NULLIF($8, ''),
           is_highest = $9,
           document_url = NULLIF($10, ''),
           approval_status = 'APPROVED',
           rejection_reason = NULL,
           is_active = TRUE,
           updated_by = NULLIF($11, '')::uuid,
           updated_at = NOW()
       WHERE id = $12::uuid
         AND staff_id = $1::uuid`,
      [
        staffId,
        cleanText(input.qualificationName),
        cleanText(input.degreeName),
        cleanText(input.institutionName),
        input.completionYear === undefined || input.completionYear === null ? null : Number(input.completionYear),
        cleanText(input.percentageOrCgpa),
        cleanText(input.teacherTraining),
        cleanText(input.certificationName),
        Boolean(input.isHighest),
        cleanText(input.documentUrl),
        cleanText(resolved.access.accountId),
        id
      ]
    );
  } else {
    await db.query(
      `INSERT INTO staff_qualifications (
        staff_id, qualification_name, degree_name, institution_name, completion_year, percentage_or_cgpa,
        teacher_training, certification_name, is_highest, document_url, approval_status, is_active, created_by, updated_by
      ) VALUES (
        $1::uuid, NULLIF($2, ''), NULLIF($3, ''), NULLIF($4, ''), $5, NULLIF($6, ''),
        NULLIF($7, ''), NULLIF($8, ''), $9, NULLIF($10, ''), 'APPROVED', TRUE, NULLIF($11, '')::uuid, NULLIF($11, '')::uuid
      )`,
      [
        staffId,
        cleanText(input.qualificationName),
        cleanText(input.degreeName),
        cleanText(input.institutionName),
        input.completionYear === undefined || input.completionYear === null ? null : Number(input.completionYear),
        cleanText(input.percentageOrCgpa),
        cleanText(input.teacherTraining),
        cleanText(input.certificationName),
        Boolean(input.isHighest),
        cleanText(input.documentUrl),
        cleanText(resolved.access.accountId)
      ]
    );
  }

  if (Boolean(input.isHighest)) {
    await db.query(
      `UPDATE staff_qualifications
       SET is_highest = FALSE,
           updated_by = NULLIF($2, '')::uuid,
           updated_at = NOW()
       WHERE staff_id = $1::uuid
         AND id <> COALESCE(NULLIF($3, '')::uuid, id)
         AND is_active = TRUE`,
      [staffId, cleanText(resolved.access.accountId), id]
    );
  }
  return { ok: true };
}

export async function deactivateStaffQualification(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  id: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const staffId = cleanText(input.staffId);
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;
  const canManageNow = canManage(resolved.access);
  const isSelf = canManageNow
    ? false
    : await isSelfStaffForRecord({ access: resolved.access, institutionId: scoped.institutionId, staffId });
  if (!canManageNow && !isSelf) return { ok: false, error: 'Not authorized to manage staff' };
  if (!canManageNow) {
    await db.query(
      `INSERT INTO staff_qualification_change_requests (
        staff_id, qualification_id, action_type, payload, status, requested_by_account_id, is_active
      ) VALUES (
        $1::uuid, $2::uuid, 'DEACTIVATE', '{}'::jsonb, 'PENDING', NULLIF($3, '')::uuid, TRUE
      )`,
      [staffId, cleanText(input.id), cleanText(resolved.access.accountId)]
    );
    return { ok: true };
  }
  await db.query(
    `UPDATE staff_qualifications
     SET is_active = FALSE,
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE id = $2::uuid
       AND staff_id = $3::uuid`,
    [cleanText(resolved.access.accountId), cleanText(input.id), staffId]
  );
  return { ok: true };
}

export async function upsertStaffExperience(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  id?: string;
  employerName: string;
  roleName?: string;
  startDate?: string;
  endDate?: string;
  notes?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const staffId = cleanText(input.staffId);
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;
  const canManageNow = canManage(resolved.access);
  const isSelf = canManageNow
    ? false
    : await isSelfStaffForRecord({ access: resolved.access, institutionId: scoped.institutionId, staffId });
  if (!canManageNow && !isSelf) return { ok: false, error: 'Not authorized to manage staff' };
  const employerName = cleanText(input.employerName);
  if (!employerName) return { ok: false, error: 'Employer name is required' };
  const id = cleanText(input.id);
  if (!canManageNow) {
    await db.query(
      `INSERT INTO staff_experience_change_requests (
        staff_id, experience_id, action_type, payload, status, requested_by_account_id, is_active
      ) VALUES (
        $1::uuid, NULLIF($2, '')::uuid, 'UPSERT',
        jsonb_build_object(
          'employerName', $3,
          'roleName', NULLIF($4, ''),
          'startDate', NULLIF($5, ''),
          'endDate', NULLIF($6, ''),
          'notes', NULLIF($7, '')
        ),
        'PENDING',
        NULLIF($8, '')::uuid,
        TRUE
      )`,
      [
        staffId,
        id,
        employerName,
        cleanText(input.roleName),
        cleanText(input.startDate),
        cleanText(input.endDate),
        cleanText(input.notes),
        cleanText(resolved.access.accountId)
      ]
    );
    return { ok: true };
  }

  if (id) {
    const lockRes = await db.query(
      `SELECT locked_by_admin
       FROM staff_experience_history
       WHERE id = $1::uuid
         AND staff_id = $2::uuid
       LIMIT 1`,
      [id, staffId]
    );
    const isLocked = Boolean(((lockRes.rows[0] as { locked_by_admin?: boolean } | undefined) || {}).locked_by_admin);
    if (isLocked && !canManageNow) return { ok: false, error: 'Experience row is locked by admin' };
    await db.query(
      `UPDATE staff_experience_history
       SET employer_name = $1,
           role_name = NULLIF($2, ''),
           start_date = NULLIF($3, '')::date,
           end_date = NULLIF($4, '')::date,
           notes = NULLIF($5, ''),
           approval_status = 'APPROVED',
           rejection_reason = NULL,
           is_active = TRUE,
           updated_by = NULLIF($6, '')::uuid,
           updated_at = NOW()
       WHERE id = $7::uuid
         AND staff_id = $8::uuid`,
      [
        employerName,
        cleanText(input.roleName),
        cleanText(input.startDate),
        cleanText(input.endDate),
        cleanText(input.notes),
        cleanText(resolved.access.accountId),
        id,
        staffId
      ]
    );
  } else {
    await db.query(
      `INSERT INTO staff_experience_history (
        staff_id, employer_name, role_name, start_date, end_date, notes, approval_status, is_active, created_by, updated_by
      ) VALUES (
        $1::uuid, $2, NULLIF($3, ''), NULLIF($4, '')::date, NULLIF($5, '')::date, NULLIF($6, ''), 'APPROVED', TRUE, NULLIF($7, '')::uuid, NULLIF($7, '')::uuid
      )`,
      [
        staffId,
        employerName,
        cleanText(input.roleName),
        cleanText(input.startDate),
        cleanText(input.endDate),
        cleanText(input.notes),
        cleanText(resolved.access.accountId)
      ]
    );
  }
  return { ok: true };
}

export async function deactivateStaffExperience(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  id: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const staffId = cleanText(input.staffId);
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;
  const canManageNow = canManage(resolved.access);
  const isSelf = canManageNow
    ? false
    : await isSelfStaffForRecord({ access: resolved.access, institutionId: scoped.institutionId, staffId });
  if (!canManageNow && !isSelf) return { ok: false, error: 'Not authorized to manage staff' };
  if (!canManageNow) {
    await db.query(
      `INSERT INTO staff_experience_change_requests (
        staff_id, experience_id, action_type, payload, status, requested_by_account_id, is_active
      ) VALUES (
        $1::uuid, $2::uuid, 'DEACTIVATE', '{}'::jsonb, 'PENDING', NULLIF($3, '')::uuid, TRUE
      )`,
      [staffId, cleanText(input.id), cleanText(resolved.access.accountId)]
    );
    return { ok: true };
  }
  await db.query(
    `UPDATE staff_experience_history
     SET is_active = FALSE,
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE id = $2::uuid
       AND staff_id = $3::uuid`,
    [cleanText(resolved.access.accountId), cleanText(input.id), staffId]
  );
  return { ok: true };
}

export async function upsertStaffAttendanceSettings(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  attendanceMode?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  weeklyOffPattern?: string;
  lateMarkRules?: string;
  overtimeAllowed?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const staffId = cleanText(input.staffId);
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;

  const modeRaw = cleanText(input.attendanceMode).toUpperCase();
  const mode = ['BIOMETRIC', 'RFID', 'MANUAL', 'GEO'].includes(modeRaw) ? modeRaw : '';
  await db.query(
    `INSERT INTO staff_attendance_settings (
      staff_id, attendance_mode, shift_start_time, shift_end_time, weekly_off_pattern, late_mark_rules, overtime_allowed, created_by, updated_by
    ) VALUES (
      $1::uuid, NULLIF($2, ''), NULLIF($3, '')::time, NULLIF($4, '')::time, NULLIF($5, ''), NULLIF($6, ''), $7, NULLIF($8, '')::uuid, NULLIF($8, '')::uuid
    )
    ON CONFLICT (staff_id) DO UPDATE
    SET attendance_mode = EXCLUDED.attendance_mode,
        shift_start_time = EXCLUDED.shift_start_time,
        shift_end_time = EXCLUDED.shift_end_time,
        weekly_off_pattern = EXCLUDED.weekly_off_pattern,
        late_mark_rules = EXCLUDED.late_mark_rules,
        overtime_allowed = EXCLUDED.overtime_allowed,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()`,
    [
      staffId,
      mode,
      cleanText(input.shiftStartTime),
      cleanText(input.shiftEndTime),
      cleanText(input.weeklyOffPattern),
      cleanText(input.lateMarkRules),
      Boolean(input.overtimeAllowed),
      cleanText(resolved.access.accountId)
    ]
  );
  return { ok: true };
}

export async function upsertStaffLeaveBalance(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  leaveType: string;
  balanceDays: number;
  carryForwardDays?: number;
  asOfDate?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const staffId = cleanText(input.staffId);
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;
  const leaveType = cleanText(input.leaveType).toUpperCase();
  if (!leaveType) return { ok: false, error: 'leaveType is required' };

  await db.query(
    `INSERT INTO staff_leave_balance (
      staff_id, leave_type, balance_days, carry_forward_days, as_of_date, created_by, updated_by
    ) VALUES (
      $1::uuid, $2, $3, $4, COALESCE(NULLIF($5, '')::date, CURRENT_DATE), NULLIF($6, '')::uuid, NULLIF($6, '')::uuid
    )
    ON CONFLICT (staff_id, leave_type, as_of_date) DO UPDATE
    SET balance_days = EXCLUDED.balance_days,
        carry_forward_days = EXCLUDED.carry_forward_days,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()`,
    [
      staffId,
      leaveType,
      Number(input.balanceDays || 0),
      Number(input.carryForwardDays || 0),
      cleanText(input.asOfDate),
      cleanText(resolved.access.accountId)
    ]
  );
  return { ok: true };
}

export async function listStaffWorkflowRequests(input: {
  token: string;
  institutionId?: string;
  staffId?: string;
  status?: string;
}): Promise<{ ok: true; rows: Array<Record<string, unknown>> } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['WORKFLOW_APPROVALS']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to review staff workflow requests' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const params: unknown[] = [scoped.institutionId];
  let where = '';
  const staffId = cleanText(input.staffId);
  if (staffId) {
    params.push(staffId);
    where += ` AND s.id = $${params.length}::uuid`;
  }
  const status = cleanText(input.status).toUpperCase();
  if (status) {
    params.push(status);
    where += ` AND req.status = $${params.length}`;
  }

  const out = await db.query(
    `SELECT req.id::text AS id,
            req.created_at::text AS created_at,
            req.status,
            req.action_type,
            req.payload,
            req.review_notes,
            req.reviewed_at::text AS reviewed_at,
            s.id::text AS staff_id,
            s.full_name,
            'QUALIFICATION'::text AS request_type
     FROM staff_qualification_change_requests req
     JOIN staff s ON s.id = req.staff_id
     WHERE s.institution_id = $1::uuid${where}
     UNION ALL
     SELECT req.id::text AS id,
            req.created_at::text AS created_at,
            req.status,
            req.action_type,
            req.payload,
            req.review_notes,
            req.reviewed_at::text AS reviewed_at,
            s.id::text AS staff_id,
            s.full_name,
            'EXPERIENCE'::text AS request_type
     FROM staff_experience_change_requests req
     JOIN staff s ON s.id = req.staff_id
     WHERE s.institution_id = $1::uuid${where}
     ORDER BY created_at DESC
     LIMIT 500`,
    params
  );
  return { ok: true, rows: out.rows as Array<Record<string, unknown>> };
}

export async function reviewStaffWorkflowRequest(input: {
  token: string;
  institutionId?: string;
  requestType: 'QUALIFICATION' | 'EXPERIENCE';
  requestId: string;
  decision: 'APPROVE' | 'REJECT';
  reviewNotes?: string;
  lockAfterApprove?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['WORKFLOW_APPROVALS']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to review staff workflow requests' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const requestType = cleanText(input.requestType).toUpperCase() === 'EXPERIENCE' ? 'EXPERIENCE' : 'QUALIFICATION';
  const decision = cleanText(input.decision).toUpperCase() === 'REJECT' ? 'REJECT' : 'APPROVE';
  const requestId = cleanText(input.requestId);
  if (!requestId) return { ok: false, error: 'requestId is required' };

  if (requestType === 'QUALIFICATION') {
    const reqRes = await db.query(
      `SELECT req.id::text AS id, req.staff_id::text AS staff_id, req.qualification_id::text AS qualification_id,
              req.action_type, req.payload, req.status
       FROM staff_qualification_change_requests req
       JOIN staff s ON s.id = req.staff_id
       WHERE req.id = $1::uuid
         AND s.institution_id = $2::uuid
       LIMIT 1`,
      [requestId, scoped.institutionId]
    );
    const row = (reqRes.rows[0] as Record<string, unknown> | undefined) || null;
    if (!row) return { ok: false, error: 'Workflow request not found' };
    if (String(row.status || '') !== 'PENDING') return { ok: false, error: 'Only pending requests can be reviewed' };
    const staffId = cleanText(row.staff_id);
    const qualificationId = cleanText(row.qualification_id);
    const actionType = cleanText(row.action_type).toUpperCase();
    const payload = (row.payload as Record<string, unknown>) || {};
    let targetId = qualificationId;

    if (decision === 'APPROVE') {
      if (actionType === 'DEACTIVATE' && qualificationId) {
        await db.query(
          `UPDATE staff_qualifications
           SET is_active = FALSE,
               approval_status = 'APPROVED',
               rejection_reason = NULL,
               updated_by = NULLIF($1, '')::uuid,
               updated_at = NOW()
           WHERE id = $2::uuid
             AND staff_id = $3::uuid`,
          [cleanText(resolved.access.accountId), qualificationId, staffId]
        );
      } else if (qualificationId) {
        await db.query(
          `UPDATE staff_qualifications
           SET qualification_name = NULLIF($2, ''),
               degree_name = NULLIF($3, ''),
               institution_name = NULLIF($4, ''),
               completion_year = NULLIF($5, '')::int,
               percentage_or_cgpa = NULLIF($6, ''),
               teacher_training = NULLIF($7, ''),
               certification_name = NULLIF($8, ''),
               is_highest = $9,
               document_url = NULLIF($10, ''),
               approval_status = 'APPROVED',
               rejection_reason = NULL,
               is_active = TRUE,
               updated_by = NULLIF($11, '')::uuid,
               updated_at = NOW()
           WHERE id = $12::uuid
             AND staff_id = $1::uuid`,
          [
            staffId,
            cleanText(payload.qualificationName),
            cleanText(payload.degreeName),
            cleanText(payload.institutionName),
            cleanText(payload.completionYear),
            cleanText(payload.percentageOrCgpa),
            cleanText(payload.teacherTraining),
            cleanText(payload.certificationName),
            Boolean(payload.isHighest),
            cleanText(payload.documentUrl),
            cleanText(resolved.access.accountId),
            qualificationId
          ]
        );
      } else {
        const insRes = await db.query(
          `INSERT INTO staff_qualifications (
            staff_id, qualification_name, degree_name, institution_name, completion_year, percentage_or_cgpa,
            teacher_training, certification_name, is_highest, document_url, approval_status, is_active, created_by, updated_by
          ) VALUES (
            $1::uuid, NULLIF($2, ''), NULLIF($3, ''), NULLIF($4, ''), NULLIF($5, '')::int, NULLIF($6, ''),
            NULLIF($7, ''), NULLIF($8, ''), $9, NULLIF($10, ''), 'APPROVED', TRUE, NULLIF($11, '')::uuid, NULLIF($11, '')::uuid
          )
          RETURNING id::text AS id`,
          [
            staffId,
            cleanText(payload.qualificationName),
            cleanText(payload.degreeName),
            cleanText(payload.institutionName),
            cleanText(payload.completionYear),
            cleanText(payload.percentageOrCgpa),
            cleanText(payload.teacherTraining),
            cleanText(payload.certificationName),
            Boolean(payload.isHighest),
            cleanText(payload.documentUrl),
            cleanText(resolved.access.accountId)
          ]
        );
        targetId = cleanText(((insRes.rows[0] as { id?: string } | undefined) || {}).id);
      }
      if (Boolean(payload.isHighest)) {
        await db.query(
          `UPDATE staff_qualifications
           SET is_highest = FALSE,
               updated_by = NULLIF($2, '')::uuid,
               updated_at = NOW()
           WHERE staff_id = $1::uuid
             AND id <> NULLIF($3, '')::uuid
             AND is_active = TRUE`,
          [staffId, cleanText(resolved.access.accountId), targetId]
        );
      }
      if (Boolean(input.lockAfterApprove) && targetId) {
        await db.query(
          `UPDATE staff_qualifications
           SET locked_by_admin = TRUE,
               locked_by = NULLIF($1, '')::uuid,
               locked_at = NOW(),
               updated_by = NULLIF($1, '')::uuid,
               updated_at = NOW()
           WHERE id = $2::uuid`,
          [cleanText(resolved.access.accountId), targetId]
        );
      }
    }

    await db.query(
      `UPDATE staff_qualification_change_requests
       SET status = $2,
           reviewed_by_account_id = NULLIF($3, '')::uuid,
           reviewed_at = NOW(),
           review_notes = NULLIF($4, ''),
           is_active = FALSE
       WHERE id = $1::uuid`,
      [requestId, decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', cleanText(resolved.access.accountId), cleanText(input.reviewNotes)]
    );
    if (decision === 'REJECT' && qualificationId) {
      await db.query(
        `UPDATE staff_qualifications
         SET approval_status = 'REJECTED',
             rejection_reason = NULLIF($1, ''),
             updated_by = NULLIF($2, '')::uuid,
             updated_at = NOW()
         WHERE id = $3::uuid`,
        [cleanText(input.reviewNotes), cleanText(resolved.access.accountId), qualificationId]
      );
    }
    return { ok: true };
  }

  const reqRes = await db.query(
    `SELECT req.id::text AS id, req.staff_id::text AS staff_id, req.experience_id::text AS experience_id,
            req.action_type, req.payload, req.status
     FROM staff_experience_change_requests req
     JOIN staff s ON s.id = req.staff_id
     WHERE req.id = $1::uuid
       AND s.institution_id = $2::uuid
     LIMIT 1`,
    [requestId, scoped.institutionId]
  );
  const row = (reqRes.rows[0] as Record<string, unknown> | undefined) || null;
  if (!row) return { ok: false, error: 'Workflow request not found' };
  if (String(row.status || '') !== 'PENDING') return { ok: false, error: 'Only pending requests can be reviewed' };
  const staffId = cleanText(row.staff_id);
  const experienceId = cleanText(row.experience_id);
  const actionType = cleanText(row.action_type).toUpperCase();
  const payload = (row.payload as Record<string, unknown>) || {};
  let targetId = experienceId;

  if (decision === 'APPROVE') {
    if (actionType === 'DEACTIVATE' && experienceId) {
      await db.query(
        `UPDATE staff_experience_history
         SET is_active = FALSE,
             approval_status = 'APPROVED',
             rejection_reason = NULL,
             updated_by = NULLIF($1, '')::uuid,
             updated_at = NOW()
         WHERE id = $2::uuid
           AND staff_id = $3::uuid`,
        [cleanText(resolved.access.accountId), experienceId, staffId]
      );
    } else if (experienceId) {
      await db.query(
        `UPDATE staff_experience_history
         SET employer_name = $1,
             role_name = NULLIF($2, ''),
             start_date = NULLIF($3, '')::date,
             end_date = NULLIF($4, '')::date,
             notes = NULLIF($5, ''),
             approval_status = 'APPROVED',
             rejection_reason = NULL,
             is_active = TRUE,
             updated_by = NULLIF($6, '')::uuid,
             updated_at = NOW()
         WHERE id = $7::uuid
           AND staff_id = $8::uuid`,
        [
          cleanText(payload.employerName),
          cleanText(payload.roleName),
          cleanText(payload.startDate),
          cleanText(payload.endDate),
          cleanText(payload.notes),
          cleanText(resolved.access.accountId),
          experienceId,
          staffId
        ]
      );
    } else {
      const insRes = await db.query(
        `INSERT INTO staff_experience_history (
          staff_id, employer_name, role_name, start_date, end_date, notes, approval_status, is_active, created_by, updated_by
        ) VALUES (
          $1::uuid, $2, NULLIF($3, ''), NULLIF($4, '')::date, NULLIF($5, '')::date, NULLIF($6, ''), 'APPROVED', TRUE, NULLIF($7, '')::uuid, NULLIF($7, '')::uuid
        )
        RETURNING id::text AS id`,
        [
          staffId,
          cleanText(payload.employerName),
          cleanText(payload.roleName),
          cleanText(payload.startDate),
          cleanText(payload.endDate),
          cleanText(payload.notes),
          cleanText(resolved.access.accountId)
        ]
      );
      targetId = cleanText(((insRes.rows[0] as { id?: string } | undefined) || {}).id);
    }
    if (Boolean(input.lockAfterApprove) && targetId) {
      await db.query(
        `UPDATE staff_experience_history
         SET locked_by_admin = TRUE,
             locked_by = NULLIF($1, '')::uuid,
             locked_at = NOW(),
             updated_by = NULLIF($1, '')::uuid,
             updated_at = NOW()
         WHERE id = $2::uuid`,
        [cleanText(resolved.access.accountId), targetId]
      );
    }
  }

  await db.query(
    `UPDATE staff_experience_change_requests
     SET status = $2,
         reviewed_by_account_id = NULLIF($3, '')::uuid,
         reviewed_at = NOW(),
         review_notes = NULLIF($4, ''),
         is_active = FALSE
     WHERE id = $1::uuid`,
    [requestId, decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', cleanText(resolved.access.accountId), cleanText(input.reviewNotes)]
  );
  if (decision === 'REJECT' && experienceId) {
    await db.query(
      `UPDATE staff_experience_history
       SET approval_status = 'REJECTED',
           rejection_reason = NULLIF($1, ''),
           updated_by = NULLIF($2, '')::uuid,
           updated_at = NOW()
       WHERE id = $3::uuid`,
      [cleanText(input.reviewNotes), cleanText(resolved.access.accountId), experienceId]
    );
  }
  return { ok: true };
}

export async function listInstitutionLeavePolicies(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; canManage: boolean; rows: Array<Record<string, unknown>> } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['LEAVE_POLICY_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view leave policies' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const out = await db.query(
    `SELECT id::text AS id, leave_type, annual_quota_days, carry_forward_limit_days, requires_manager_approval, is_active
     FROM institution_leave_policies
     WHERE institution_id = $1::uuid
     ORDER BY leave_type ASC`,
    [scoped.institutionId]
  );
  return { ok: true, canManage: canManage(resolved.access), rows: out.rows as Array<Record<string, unknown>> };
}

export async function upsertInstitutionLeavePolicy(input: {
  token: string;
  institutionId?: string;
  leaveType: string;
  annualQuotaDays: number;
  carryForwardLimitDays?: number;
  requiresManagerApproval?: boolean;
  isActive?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['LEAVE_POLICY_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage leave policies' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const leaveType = cleanText(input.leaveType).toUpperCase();
  if (!leaveType) return { ok: false, error: 'leaveType is required' };
  await db.query(
    `INSERT INTO institution_leave_policies (
      institution_id, leave_type, annual_quota_days, carry_forward_limit_days, requires_manager_approval, is_active, created_by, updated_by
    ) VALUES (
      $1::uuid, $2, $3, $4, $5, $6, NULLIF($7, '')::uuid, NULLIF($7, '')::uuid
    )
    ON CONFLICT (institution_id, leave_type) DO UPDATE
    SET annual_quota_days = EXCLUDED.annual_quota_days,
        carry_forward_limit_days = EXCLUDED.carry_forward_limit_days,
        requires_manager_approval = EXCLUDED.requires_manager_approval,
        is_active = EXCLUDED.is_active,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()`,
    [
      scoped.institutionId,
      leaveType,
      Number(input.annualQuotaDays || 0),
      Number(input.carryForwardLimitDays || 0),
      Boolean(input.requiresManagerApproval !== false),
      Boolean(input.isActive !== false),
      cleanText(resolved.access.accountId)
    ]
  );
  return { ok: true };
}

export async function applyStaffLeaveRequest(input: {
  token: string;
  institutionId?: string;
  staffId?: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  totalDays: number;
  reason?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not authorized to apply leave' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const leaveType = cleanText(input.leaveType).toUpperCase();
  if (!leaveType) return { ok: false, error: 'leaveType is required' };
  const totalDays = Number(input.totalDays || 0);
  if (!(totalDays > 0)) return { ok: false, error: 'totalDays must be greater than 0' };

  let staffId = cleanText(input.staffId);
  if (!staffId) {
    const ownStaffId = await resolveOwnStaffId({ access: resolved.access, institutionId: scoped.institutionId });
    if (!ownStaffId) return { ok: false, error: 'staffId is required' };
    staffId = ownStaffId;
  }
  const exists = await ensureStaffInInstitution({ staffId, institutionId: scoped.institutionId });
  if (!exists.ok) return exists;
  if (!canManage(resolved.access)) {
    const isSelf = await isSelfStaffForRecord({ access: resolved.access, institutionId: scoped.institutionId, staffId });
    if (!isSelf) return { ok: false, error: 'Not authorized to apply leave for this staff' };
  }

  const policyRes = await db.query(
    `SELECT leave_type, annual_quota_days, is_active
     FROM institution_leave_policies
     WHERE institution_id = $1::uuid
       AND leave_type = $2
       AND is_active = TRUE
     LIMIT 1`,
    [scoped.institutionId, leaveType]
  );
  if (!policyRes.rowCount) return { ok: false, error: `Leave policy is not configured for ${leaveType}` };

  await db.query(
    `INSERT INTO staff_leave_requests (
      institution_id, staff_id, leave_type, from_date, to_date, total_days, reason, status, created_by, updated_by
    ) VALUES (
      $1::uuid, $2::uuid, $3, $4::date, $5::date, $6, NULLIF($7, ''), 'PENDING', NULLIF($8, '')::uuid, NULLIF($8, '')::uuid
    )`,
    [
      scoped.institutionId,
      staffId,
      leaveType,
      cleanText(input.fromDate),
      cleanText(input.toDate),
      totalDays,
      cleanText(input.reason),
      cleanText(resolved.access.accountId)
    ]
  );
  return { ok: true };
}

export async function reviewStaffLeaveRequest(input: {
  token: string;
  institutionId?: string;
  requestId: string;
  decision: 'APPROVE' | 'REJECT' | 'CANCEL';
  note?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['WORKFLOW_APPROVALS']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to review leave requests' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const decision = cleanText(input.decision).toUpperCase();
  const status = decision === 'REJECT' ? 'REJECTED' : decision === 'CANCEL' ? 'CANCELLED' : 'APPROVED';
  const reqOut = await db.query(
    `SELECT id::text AS id, staff_id::text AS staff_id, leave_type, total_days, status
     FROM staff_leave_requests
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
     LIMIT 1`,
    [cleanText(input.requestId), scoped.institutionId]
  );
  const row = (reqOut.rows[0] as Record<string, unknown> | undefined) || null;
  if (!row) return { ok: false, error: 'Leave request not found' };
  if (String(row.status || '') !== 'PENDING') return { ok: false, error: 'Only pending leave requests can be reviewed' };
  if (status === 'APPROVED') {
    const staffId = cleanText(row.staff_id);
    const leaveType = cleanText(row.leave_type).toUpperCase();
    const days = Number(row.total_days || 0);
    const balRes = await db.query(
      `SELECT balance_days
       FROM staff_leave_balance
       WHERE staff_id = $1::uuid
         AND leave_type = $2
       ORDER BY as_of_date DESC, updated_at DESC
       LIMIT 1`,
      [staffId, leaveType]
    );
    const currentBalance = Number(((balRes.rows[0] as { balance_days?: number } | undefined) || {}).balance_days || 0);
    if (currentBalance < days) return { ok: false, error: `Insufficient ${leaveType} balance` };
    await db.query(
      `INSERT INTO staff_leave_balance (
        staff_id, leave_type, balance_days, carry_forward_days, as_of_date, created_by, updated_by
      ) VALUES (
        $1::uuid, $2, $3, 0, CURRENT_DATE, NULLIF($4, '')::uuid, NULLIF($4, '')::uuid
      )
      ON CONFLICT (staff_id, leave_type, as_of_date) DO UPDATE
      SET balance_days = staff_leave_balance.balance_days - $5,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()`,
      [
        staffId,
        leaveType,
        currentBalance - days,
        cleanText(resolved.access.accountId),
        days
      ]
    );
  }
  await db.query(
    `UPDATE staff_leave_requests
     SET status = $2,
         approved_by = NULLIF($3, '')::uuid,
         approved_at = NOW(),
         rejection_reason = CASE WHEN $2 IN ('REJECTED', 'CANCELLED') THEN NULLIF($4, '') ELSE NULL END,
         updated_by = NULLIF($3, '')::uuid,
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [cleanText(input.requestId), status, cleanText(resolved.access.accountId), cleanText(input.note)]
  );
  return { ok: true };
}

export async function listStaffLeaveRequests(input: {
  token: string;
  institutionId?: string;
  staffId?: string;
  status?: string;
}): Promise<{ ok: true; canManage: boolean; rows: Array<Record<string, unknown>> } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view leave requests' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const params: unknown[] = [scoped.institutionId];
  let where = '';
  const status = cleanText(input.status).toUpperCase();
  if (status) {
    params.push(status);
    where += ` AND lr.status = $${params.length}`;
  }
  let staffId = cleanText(input.staffId);
  if (!canManage(resolved.access)) {
    const ownStaffId = await resolveOwnStaffId({ access: resolved.access, institutionId: scoped.institutionId });
    if (!ownStaffId) return { ok: true, canManage: false, rows: [] };
    staffId = ownStaffId;
  }
  if (staffId) {
    params.push(staffId);
    where += ` AND lr.staff_id = $${params.length}::uuid`;
  }
  const out = await db.query(
    `SELECT lr.id::text AS id, lr.staff_id::text AS staff_id, s.full_name, lr.leave_type, lr.from_date::text AS from_date, lr.to_date::text AS to_date,
            lr.total_days, lr.reason, lr.status, lr.created_at::text AS created_at, lr.rejection_reason
     FROM staff_leave_requests lr
     JOIN staff s ON s.id = lr.staff_id
     WHERE lr.institution_id = $1::uuid${where}
     ORDER BY lr.created_at DESC
     LIMIT 500`,
    params
  );
  return { ok: true, canManage: canManage(resolved.access), rows: out.rows as Array<Record<string, unknown>> };
}

export async function getStaffSensitiveDetails(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  reason: string;
}): Promise<StaffSensitiveResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view HR staff' };
  if (!canViewSensitiveStaffFields(resolved.access)) {
    return { ok: false, error: 'Not authorized to view sensitive staff fields' };
  }
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const staffId = cleanText(input.staffId);
  if (!staffId) return { ok: false, error: 'staffId is required' };
  const reason = cleanText(input.reason);
  if (reason.length < 8) return { ok: false, error: 'Access reason is required (min 8 chars)' };

  const secret = staffPiiSecret();
  const out = await db.query(
    `SELECT
       s.id::text AS staff_id,
       s.full_name,
       COALESCE(sgi.aadhaar_masked, '') AS aadhaar_masked,
       CASE WHEN sgi.aadhaar_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(sgi.aadhaar_encrypted, $1)::text END AS aadhaar_number,
       COALESCE(sgi.pan_masked, '') AS pan_masked,
       CASE WHEN sgi.pan_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(sgi.pan_encrypted, $1)::text END AS pan_number,
       COALESCE(sbd.account_number_masked, '') AS bank_account_masked,
       CASE WHEN sbd.account_number_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(sbd.account_number_encrypted, $1)::text END AS bank_account_number
     FROM staff s
     LEFT JOIN staff_government_ids sgi ON sgi.staff_id = s.id
     LEFT JOIN staff_bank_details sbd ON sbd.staff_id = s.id
     WHERE s.id = $2::uuid
       AND s.institution_id = $3::uuid
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [secret, staffId, scoped.institutionId]
  );
  const row = (out.rows[0] as Record<string, unknown> | undefined) || null;
  if (!row) return { ok: false, error: 'Staff not found for institution' };

  await db.query(
    `INSERT INTO staff_audit_logs (
      staff_id, actor_account_id, actor_profile_id, event_code, field_name, reason, created_at
    )
    SELECT
      $1::uuid,
      NULLIF($2, '')::uuid,
      NULLIF($3, '')::uuid,
      'SENSITIVE_READ',
      field_name,
      $4,
      NOW()
    FROM UNNEST(ARRAY[
      'STAFF_AADHAAR',
      'STAFF_PAN',
      'STAFF_BANK_ACCOUNT'
    ]::text[]) AS field_name`,
    [staffId, cleanText(resolved.access.accountId), cleanText(resolved.access.profileId), reason]
  );

  return {
    ok: true,
    staff: {
      staffId: String(row.staff_id || ''),
      fullName: String(row.full_name || ''),
      aadhaarMasked: String(row.aadhaar_masked || ''),
      aadhaarNumber: row.aadhaar_number ? String(row.aadhaar_number) : null,
      panMasked: String(row.pan_masked || ''),
      panNumber: row.pan_number ? String(row.pan_number) : null,
      bankAccountMasked: String(row.bank_account_masked || ''),
      bankAccountNumber: row.bank_account_number ? String(row.bank_account_number) : null
    }
  };
}

export async function loadStaffValidationRules(input: {
  token: string;
  institutionId?: string;
}): Promise<StaffValidationResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT', 'HR_SETTINGS']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view HR settings' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const defaults = defaultValidationRules();

  const out = await db.query(
    `SELECT
       require_pan,
       require_aadhaar,
       require_dob,
       require_gender,
       require_email,
       require_address,
       require_emergency_contact,
       require_blood_group,
       require_bank_details,
       require_profile_photo,
       pay_calc_mode,
       da_percent,
       ta_percent,
       hra_percent,
       pf_deduction_percent,
       pan_regex,
       aadhaar_regex,
       email_regex,
       mask_aadhaar_in_ui,
       mandatory_docs_json
     FROM staff_validation_rules
     WHERE institution_id = $1::uuid
       AND is_active = TRUE
     LIMIT 1`,
    [scoped.institutionId]
  );
  const row = (out.rows[0] as Record<string, unknown> | undefined) || null;
  if (!row) return { ok: true, canManage: canManage(resolved.access), rules: defaults };

  const mandatoryRaw = row.mandatory_docs_json && typeof row.mandatory_docs_json === 'object'
    ? (row.mandatory_docs_json as Record<string, unknown>)
    : {};

  return {
    ok: true,
    canManage: canManage(resolved.access),
    rules: {
      requirePan: Boolean(row.require_pan),
      requireAadhaar: Boolean(row.require_aadhaar),
      requireDob: Boolean(row.require_dob),
      requireGender: Boolean(row.require_gender),
      requireEmail: Boolean(row.require_email),
      requireAddress: Boolean(row.require_address),
      requireEmergencyContact: Boolean(row.require_emergency_contact),
      requireBloodGroup: Boolean(row.require_blood_group),
      requireBankDetails: Boolean(row.require_bank_details),
      requireProfilePhoto: Boolean(row.require_profile_photo),
      payCalcMode: String(row.pay_calc_mode || defaults.payCalcMode) === 'AUTO_FROM_BASIC' ? 'AUTO_FROM_BASIC' : 'MANUAL_COMPONENTS',
      daPercent: normalizeNum(row.da_percent),
      taPercent: normalizeNum(row.ta_percent),
      hraPercent: normalizeNum(row.hra_percent),
      pfDeductionPercent: normalizeNum(row.pf_deduction_percent),
      panRegex: cleanText(row.pan_regex) || defaults.panRegex,
      aadhaarRegex: cleanText(row.aadhaar_regex) || defaults.aadhaarRegex,
      emailRegex: cleanText(row.email_regex) || defaults.emailRegex,
      maskAadhaarInUi: row.mask_aadhaar_in_ui === undefined ? defaults.maskAadhaarInUi : Boolean(row.mask_aadhaar_in_ui),
      mandatoryDocs: {
        TEACHING: toDocCodes(mandatoryRaw.TEACHING),
        NON_TEACHING: toDocCodes(mandatoryRaw.NON_TEACHING)
      }
    }
  };
}

export async function saveStaffValidationRules(input: {
  token: string;
  institutionId?: string;
  requirePan?: boolean;
  requireAadhaar?: boolean;
  requireDob?: boolean;
  requireGender?: boolean;
  requireEmail?: boolean;
  requireAddress?: boolean;
  requireEmergencyContact?: boolean;
  requireBloodGroup?: boolean;
  requireBankDetails?: boolean;
  requireProfilePhoto?: boolean;
  payCalcMode?: string;
  daPercent?: number;
  taPercent?: number;
  hraPercent?: number;
  pfDeductionPercent?: number;
  panRegex?: string;
  aadhaarRegex?: string;
  emailRegex?: string;
  maskAadhaarInUi?: boolean;
  mandatoryDocs?: Record<string, unknown>;
}): Promise<StaffValidationSaveResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['HR_SETTINGS']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage HR settings' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const defaults = defaultValidationRules();
  const mandatoryRaw = input.mandatoryDocs && typeof input.mandatoryDocs === 'object' ? input.mandatoryDocs : {};
  const mandatoryDocs = {
    TEACHING: toDocCodes((mandatoryRaw as Record<string, unknown>).TEACHING),
    NON_TEACHING: toDocCodes((mandatoryRaw as Record<string, unknown>).NON_TEACHING)
  };

  await db.query(
    `INSERT INTO staff_validation_rules (
      institution_id,
      require_pan,
      require_aadhaar,
      require_dob,
      require_gender,
      require_email,
      require_address,
      require_emergency_contact,
      require_blood_group,
      require_bank_details,
      require_profile_photo,
      pay_calc_mode,
      da_percent,
      ta_percent,
      hra_percent,
      pf_deduction_percent,
      pan_regex,
      aadhaar_regex,
      email_regex,
      mask_aadhaar_in_ui,
      mandatory_docs_json,
      is_active,
      updated_by,
      created_at,
      updated_at
    ) VALUES (
      $1::uuid,
      $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
      $12, $13, $14, $15, $16, $17, $18, $19, $20,
      $21::jsonb,
      TRUE,
      NULLIF($22, '')::uuid,
      NOW(),
      NOW()
    )
    ON CONFLICT (institution_id) DO UPDATE
    SET require_pan = EXCLUDED.require_pan,
        require_aadhaar = EXCLUDED.require_aadhaar,
        require_dob = EXCLUDED.require_dob,
        require_gender = EXCLUDED.require_gender,
        require_email = EXCLUDED.require_email,
        require_address = EXCLUDED.require_address,
        require_emergency_contact = EXCLUDED.require_emergency_contact,
        require_blood_group = EXCLUDED.require_blood_group,
        require_bank_details = EXCLUDED.require_bank_details,
        require_profile_photo = EXCLUDED.require_profile_photo,
        pay_calc_mode = EXCLUDED.pay_calc_mode,
        da_percent = EXCLUDED.da_percent,
        ta_percent = EXCLUDED.ta_percent,
        hra_percent = EXCLUDED.hra_percent,
        pf_deduction_percent = EXCLUDED.pf_deduction_percent,
        pan_regex = EXCLUDED.pan_regex,
        aadhaar_regex = EXCLUDED.aadhaar_regex,
        email_regex = EXCLUDED.email_regex,
        mask_aadhaar_in_ui = EXCLUDED.mask_aadhaar_in_ui,
        mandatory_docs_json = EXCLUDED.mandatory_docs_json,
        is_active = TRUE,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()`,
    [
      scoped.institutionId,
      normalizeBool(input.requirePan, defaults.requirePan),
      normalizeBool(input.requireAadhaar, defaults.requireAadhaar),
      normalizeBool(input.requireDob, defaults.requireDob),
      normalizeBool(input.requireGender, defaults.requireGender),
      normalizeBool(input.requireEmail, defaults.requireEmail),
      normalizeBool(input.requireAddress, defaults.requireAddress),
      normalizeBool(input.requireEmergencyContact, defaults.requireEmergencyContact),
      normalizeBool(input.requireBloodGroup, defaults.requireBloodGroup),
      normalizeBool(input.requireBankDetails, defaults.requireBankDetails),
      normalizeBool(input.requireProfilePhoto, defaults.requireProfilePhoto),
      cleanText(input.payCalcMode).toUpperCase() === 'AUTO_FROM_BASIC' ? 'AUTO_FROM_BASIC' : defaults.payCalcMode,
      normalizeNum(input.daPercent),
      normalizeNum(input.taPercent),
      normalizeNum(input.hraPercent),
      normalizeNum(input.pfDeductionPercent),
      cleanText(input.panRegex) || defaults.panRegex,
      cleanText(input.aadhaarRegex) || defaults.aadhaarRegex,
      cleanText(input.emailRegex) || defaults.emailRegex,
      normalizeBool(input.maskAadhaarInUi, defaults.maskAadhaarInUi),
      JSON.stringify(mandatoryDocs),
      resolved.access.accountId
    ]
  );

  return { ok: true };
}

export async function uploadStaffPhoto(input: {
  token: string;
  institutionId?: string;
  staffId?: string;
  fileName?: string;
  mimeType: string;
  dataBase64: string;
}): Promise<{ ok: true; photoPath: string; photoUrl: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to upload staff photo' };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const mimeType = cleanText(input.mimeType).toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(mimeType)) {
    return { ok: false, error: 'Only PNG/JPEG/WEBP images are supported' };
  }
  const raw = cleanText(input.dataBase64);
  const data = raw.includes(',') ? raw.split(',').pop() || '' : raw;
  if (!data) return { ok: false, error: 'Image payload is required' };
  let buf: Buffer;
  try {
    buf = Buffer.from(data, 'base64');
  } catch (_err) {
    return { ok: false, error: 'Invalid image payload' };
  }
  if (!buf.length) return { ok: false, error: 'Empty image payload' };
  const maxBytes = 2 * 1024 * 1024;
  if (buf.length > maxBytes) return { ok: false, error: 'Image exceeds 2MB limit' };

  const ext = detectImageExtension(mimeType);
  let staffId = cleanText(input.staffId);
  if (staffId) {
    const check = await db.query(
      `SELECT id::text AS id
       FROM staff
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND soft_deleted = FALSE
       LIMIT 1`,
      [staffId, scoped.institutionId]
    );
    if (!check.rowCount) return { ok: false, error: 'Invalid staffId for institution' };
  }
  const sourceName = cleanText(input.fileName || 'staff-photo').replace(/\.[a-z0-9]{1,8}$/i, '');
  const stem = staffId || safeFileStem(sourceName || 'staff-photo');
  const fileName = `${stem}.${ext}`;
  const relativePath = path.posix.join('staff-photos', fileName);
  const absoluteDir = path.resolve(process.cwd(), 'uploads', 'staff-photos');
  await fs.mkdir(absoluteDir, { recursive: true });
  const absolutePath = path.resolve(absoluteDir, fileName);
  await fs.writeFile(absolutePath, buf);
  const photoPath = `/${path.posix.join('uploads', relativePath)}`;
  if (staffId) {
    await db.query(
      `UPDATE staff
       SET profile_photo_url = $1,
           updated_by = NULLIF($2, '')::uuid,
           updated_at = NOW()
       WHERE id = $3::uuid
         AND institution_id = $4::uuid
         AND soft_deleted = FALSE`,
      [photoPath, resolved.access.accountId, staffId, scoped.institutionId]
    );
  }
  return { ok: true, photoPath, photoUrl: photoPath };
}

export async function uploadOwnStaffPhoto(input: {
  token: string;
  institutionId?: string;
  staffId?: string;
  fileName?: string;
  mimeType: string;
  dataBase64: string;
}): Promise<{ ok: true; photoPath: string; photoUrl: string } | { ok: false; error: string }> {
  const own = await resolveOwnStaffIdentity({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!own.ok) return own;
  const mimeType = cleanText(input.mimeType).toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(mimeType)) {
    return { ok: false, error: 'Only PNG/JPEG/WEBP images are supported' };
  }
  const raw = cleanText(input.dataBase64);
  const data = raw.includes(',') ? raw.split(',').pop() || '' : raw;
  if (!data) return { ok: false, error: 'Image payload is required' };
  let buf: Buffer;
  try {
    buf = Buffer.from(data, 'base64');
  } catch (_err) {
    return { ok: false, error: 'Invalid image payload' };
  }
  if (!buf.length) return { ok: false, error: 'Empty image payload' };
  const maxBytes = 2 * 1024 * 1024;
  if (buf.length > maxBytes) return { ok: false, error: 'Image exceeds 2MB limit' };

  const profileRes = await db.query(
    `SELECT id::text AS id
     FROM staff s
     JOIN staff_contacts sc ON sc.staff_id = s.id
     WHERE s.institution_id = $1::uuid
       AND s.soft_deleted = FALSE
       AND (sc.mobile_primary = $2 OR sc.mobile_lookup = contact_index($2))
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [own.institutionId, own.mobileNumber]
  );
  const staffId = cleanText((profileRes.rows[0] as { id?: string } | undefined)?.id);
  if (!staffId) return { ok: false, error: 'Staff profile not found for current account' };
  const ext = detectImageExtension(mimeType);
  const fileName = `${staffId}.${ext}`;
  const relativePath = path.posix.join('staff-photos', fileName);
  const absoluteDir = path.resolve(process.cwd(), 'uploads', 'staff-photos');
  await fs.mkdir(absoluteDir, { recursive: true });
  const absolutePath = path.resolve(absoluteDir, fileName);
  await fs.writeFile(absolutePath, buf);
  const photoPath = `/${path.posix.join('uploads', relativePath)}`;
  await db.query(
    `UPDATE staff
     SET profile_photo_url = $1,
         updated_by = NULLIF($2, '')::uuid,
         updated_at = NOW()
     WHERE id = $3::uuid
       AND institution_id = $4::uuid
       AND soft_deleted = FALSE`,
    [photoPath, own.access.accountId, staffId, own.institutionId]
  );
  return { ok: true, photoPath, photoUrl: photoPath };
}

export async function uploadOwnStaffWorkflowDocument(input: {
  token: string;
  institutionId?: string;
  fileName?: string;
  mimeType: string;
  dataBase64: string;
}): Promise<{ ok: true; documentPath: string; documentUrl: string } | { ok: false; error: string }> {
  const own = await resolveOwnStaffIdentity({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!own.ok) return own;
  const mimeType = cleanText(input.mimeType).toLowerCase();
  const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf'];
  if (!allowed.includes(mimeType)) return { ok: false, error: 'Only image/pdf documents are supported' };
  const raw = cleanText(input.dataBase64);
  const data = raw.includes(',') ? raw.split(',').pop() || '' : raw;
  if (!data) return { ok: false, error: 'Document payload is required' };
  let buf: Buffer;
  try {
    buf = Buffer.from(data, 'base64');
  } catch (_err) {
    return { ok: false, error: 'Invalid document payload' };
  }
  if (!buf.length) return { ok: false, error: 'Empty document payload' };
  const maxBytes = 5 * 1024 * 1024;
  if (buf.length > maxBytes) return { ok: false, error: 'Document exceeds 5MB limit' };
  const ownStaffId = await resolveOwnStaffId({ access: own.access, institutionId: own.institutionId });
  if (!ownStaffId) return { ok: false, error: 'Staff profile not found for current account' };
  const ext = mimeType === 'application/pdf' ? 'pdf' : detectImageExtension(mimeType);
  const fileName = `${ownStaffId}-${Date.now()}.${ext}`;
  const relativePath = path.posix.join('staff-documents', fileName);
  const absoluteDir = path.resolve(process.cwd(), 'uploads', 'staff-documents');
  await fs.mkdir(absoluteDir, { recursive: true });
  const absolutePath = path.resolve(absoluteDir, fileName);
  await fs.writeFile(absolutePath, buf);
  const documentPath = `/${path.posix.join('uploads', relativePath)}`;
  return { ok: true, documentPath, documentUrl: documentPath };
}

export async function lookupIfscDetails(input: {
  token: string;
  ifsc: string;
}): Promise<{ ok: true; details: { ifsc: string; bankName: string; branch: string; city: string; state: string } } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not authorized to view IFSC details' };
  const ifsc = cleanText(input.ifsc).toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { ok: false, error: 'Invalid IFSC format' };

  try {
    const resp = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(ifsc)}`);
    if (!resp.ok) return { ok: false, error: 'Unable to resolve IFSC right now' };
    const data = (await resp.json()) as Record<string, unknown>;
    return {
      ok: true,
      details: {
        ifsc,
        bankName: cleanText(data.BANK),
        branch: cleanText(data.BRANCH),
        city: cleanText(data.CITY),
        state: cleanText(data.STATE)
      }
    };
  } catch (_err) {
    return { ok: false, error: 'Unable to resolve IFSC right now' };
  }
}

async function resolveOwnStaffIdentity(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; access: TenantAccessProfile; institutionId: string; mobileNumber: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const accountId = cleanText(resolved.access.accountId);
  if (!accountId) return { ok: false, error: 'Account context is required' };
  const accountRes = await db.query(
    `SELECT mobile
     FROM auth_accounts
     WHERE id = $1::uuid
     LIMIT 1`,
    [accountId]
  );
  const mobileNumber = cleanText((accountRes.rows[0] as { mobile?: string } | undefined)?.mobile);
  if (!mobileNumber) return { ok: false, error: 'Account mobile not found' };
  return { ok: true, access: resolved.access, institutionId: scoped.institutionId, mobileNumber };
}

export async function getOwnStaffProfile(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; profile: Record<string, unknown> | null } | { ok: false; error: string }> {
  const own = await resolveOwnStaffIdentity(input);
  if (!own.ok) return own;
  const out = await db.query(
    `SELECT
       s.id::text AS id,
       s.first_name,
       s.middle_name,
       s.last_name,
       s.full_name,
       s.gender,
       s.date_of_birth::text AS date_of_birth,
       s.blood_group,
       s.marital_status,
       s.nationality,
       sc.mobile_primary AS mobile_number,
       sc.mobile_alternate,
       sc.email_official,
       sc.email_personal,
       sc.whatsapp_number,
       sc.current_address_line1,
       sc.current_address_line2,
       sc.current_city,
       sc.current_state,
       sc.current_pincode,
       sc.current_country,
       sc.emergency_contact_name,
       sc.emergency_contact_relation,
       sc.emergency_contact_phone,
       COALESCE(s.profile_photo_url, '') AS profile_photo_url
     FROM staff s
     JOIN staff_contacts sc ON sc.staff_id = s.id
     WHERE s.institution_id = $1::uuid
       AND s.soft_deleted = FALSE
       AND (sc.mobile_primary = $2 OR sc.mobile_lookup = contact_index($2))
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [own.institutionId, own.mobileNumber]
  );
  const row = (out.rows[0] as Record<string, unknown> | undefined) || null;
  if (!row) return { ok: true, profile: null };
  return {
    ok: true,
    profile: {
      id: String(row.id || ''),
      firstName: String(row.first_name || ''),
      middleName: String(row.middle_name || ''),
      lastName: String(row.last_name || ''),
      fullName: String(row.full_name || ''),
      gender: String(row.gender || ''),
      dateOfBirth: String(row.date_of_birth || ''),
      bloodGroup: String(row.blood_group || ''),
      maritalStatus: String(row.marital_status || ''),
      nationality: String(row.nationality || ''),
      mobileNumber: String(row.mobile_number || ''),
      mobileAlternate: String(row.mobile_alternate || ''),
      emailOfficial: String(row.email_official || ''),
      emailPersonal: String(row.email_personal || ''),
      whatsappNumber: String(row.whatsapp_number || ''),
      currentAddressLine1: String(row.current_address_line1 || ''),
      currentAddressLine2: String(row.current_address_line2 || ''),
      currentCity: String(row.current_city || ''),
      currentState: String(row.current_state || ''),
      currentPincode: String(row.current_pincode || ''),
      currentCountry: String(row.current_country || ''),
      emergencyContactName: String(row.emergency_contact_name || ''),
      emergencyContactRelation: String(row.emergency_contact_relation || ''),
      emergencyContactPhone: String(row.emergency_contact_phone || ''),
      profilePhotoUrl: String(row.profile_photo_url || ''),
      locationLatitude: null,
      locationLongitude: null
    }
  };
}

export async function getOwnStaffWorkflow(input: {
  token: string;
  institutionId?: string;
}): Promise<StaffWorkflowResult> {
  const own = await resolveOwnStaffIdentity(input);
  if (!own.ok) return own;
  const staffId = await resolveOwnStaffId({ access: own.access, institutionId: own.institutionId });
  if (!staffId) return { ok: false, error: 'Staff profile not found for current account' };
  return getStaffWorkflow({
    token: input.token,
    institutionId: own.institutionId,
    staffId
  });
}

export async function updateOwnStaffProfile(input: {
  token: string;
  institutionId?: string;
  profilePhotoUrl?: string;
  locationLatitude?: number;
  locationLongitude?: number;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  maritalStatus?: string;
  nationality?: string;
  mobileAlternate?: string;
  emailPersonal?: string;
  whatsappNumber?: string;
  currentAddressLine1?: string;
  currentAddressLine2?: string;
  currentCity?: string;
  currentState?: string;
  currentPincode?: string;
  currentCountry?: string;
  emergencyContactName?: string;
  emergencyContactRelation?: string;
  emergencyContactPhone?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const own = await resolveOwnStaffIdentity(input);
  if (!own.ok) return own;
  const out = await db.query(
    `UPDATE staff
     SET profile_photo_url = COALESCE(NULLIF($1, ''), profile_photo_url),
         date_of_birth = COALESCE(NULLIF($3, '')::date, date_of_birth),
         gender = COALESCE(NULLIF($4, ''), gender),
         blood_group = COALESCE(NULLIF($5, ''), blood_group),
         marital_status = COALESCE(NULLIF($6, ''), marital_status),
         nationality = COALESCE(NULLIF($7, ''), nationality),
         updated_by = NULLIF($2, '')::uuid,
         updated_at = NOW()
     WHERE institution_id = $8::uuid
       AND soft_deleted = FALSE
       AND id IN (
         SELECT s.id
         FROM staff s
         JOIN staff_contacts sc ON sc.staff_id = s.id
         WHERE s.institution_id = $8::uuid
           AND s.soft_deleted = FALSE
           AND (sc.mobile_primary = $9 OR sc.mobile_lookup = contact_index($9))
       )
     RETURNING id::text AS id`,
    [
      cleanText(input.profilePhotoUrl),
      own.access.accountId,
      cleanText(input.dateOfBirth),
      cleanText(input.gender).toUpperCase(),
      cleanText(input.bloodGroup),
      cleanText(input.maritalStatus).toUpperCase(),
      cleanText(input.nationality),
      own.institutionId,
      own.mobileNumber
    ]
  );
  if (!out.rows.length) return { ok: false, error: 'Staff profile not found for current account' };
  const staffId = String((out.rows[0] as { id?: string } | undefined)?.id || '');
  if (staffId) {
    await db.query(
      `UPDATE staff_contacts
       SET mobile_alternate = COALESCE(NULLIF($1, ''), mobile_alternate),
           email_personal = COALESCE(NULLIF($2, ''), email_personal),
           whatsapp_number = COALESCE(NULLIF($3, ''), whatsapp_number),
           current_address_line1 = COALESCE(NULLIF($4, ''), current_address_line1),
           current_address_line2 = COALESCE(NULLIF($5, ''), current_address_line2),
           current_city = COALESCE(NULLIF($6, ''), current_city),
           current_state = COALESCE(NULLIF($7, ''), current_state),
           current_pincode = COALESCE(NULLIF($8, ''), current_pincode),
           current_country = COALESCE(NULLIF($9, ''), current_country),
           emergency_contact_name = COALESCE(NULLIF($10, ''), emergency_contact_name),
           emergency_contact_relation = COALESCE(NULLIF($11, ''), emergency_contact_relation),
           emergency_contact_phone = COALESCE(NULLIF($12, ''), emergency_contact_phone),
           updated_by = NULLIF($13, '')::uuid,
           updated_at = NOW()
       WHERE staff_id = $14::uuid`,
      [
        cleanText(input.mobileAlternate),
        cleanText(input.emailPersonal),
        cleanText(input.whatsappNumber),
        cleanText(input.currentAddressLine1),
        cleanText(input.currentAddressLine2),
        cleanText(input.currentCity),
        cleanText(input.currentState),
        cleanText(input.currentPincode),
        cleanText(input.currentCountry),
        cleanText(input.emergencyContactName),
        cleanText(input.emergencyContactRelation),
        cleanText(input.emergencyContactPhone),
        own.access.accountId,
        staffId
      ]
    );
  }
  return { ok: true };
}

export async function getOwnLeaveSummary(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; staffId: string; balances: Array<Record<string, unknown>>; requests: Array<Record<string, unknown>> } | { ok: false; error: string }> {
  const own = await resolveOwnStaffIdentity(input);
  if (!own.ok) return own;
  const staffId = await resolveOwnStaffId({ access: own.access, institutionId: own.institutionId });
  if (!staffId) return { ok: false, error: 'Staff profile not found for current account' };
  const [bal, req] = await Promise.all([
    db.query(
      `SELECT DISTINCT ON (leave_type) leave_type, balance_days, carry_forward_days, as_of_date::text AS as_of_date
       FROM staff_leave_balance
       WHERE staff_id = $1::uuid
       ORDER BY leave_type ASC, as_of_date DESC, updated_at DESC`,
      [staffId]
    ),
    db.query(
      `SELECT id::text AS id, leave_type, from_date::text AS from_date, to_date::text AS to_date, total_days, reason, status, created_at::text AS created_at, rejection_reason
       FROM staff_leave_requests
       WHERE staff_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 200`,
      [staffId]
    )
  ]);
  return {
    ok: true,
    staffId,
    balances: bal.rows as Array<Record<string, unknown>>,
    requests: req.rows as Array<Record<string, unknown>>
  };
}

export async function listMyActionTasks(input: {
  token: string;
  institutionId?: string;
}): Promise<{ ok: true; rows: Array<Record<string, unknown>> } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['WORKFLOW_APPROVALS']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const rows: Array<Record<string, unknown>> = [];
  const accountId = cleanText(resolved.access.accountId);
  const now = new Date();
  const taskStateMap = await loadTaskStateMap({
    accountId,
    institutionId: scoped.institutionId
  });

  if (canManage(resolved.access)) {
    const [qPending, ePending, leavePending] = await Promise.all([
      db.query(
        `SELECT COUNT(*)::int AS total
         FROM staff_qualification_change_requests req
         JOIN staff s ON s.id = req.staff_id
         WHERE s.institution_id = $1::uuid
           AND req.status = 'PENDING'`,
        [scoped.institutionId]
      ),
      db.query(
        `SELECT COUNT(*)::int AS total
         FROM staff_experience_change_requests req
         JOIN staff s ON s.id = req.staff_id
         WHERE s.institution_id = $1::uuid
           AND req.status = 'PENDING'`,
        [scoped.institutionId]
      ),
      db.query(
        `SELECT COUNT(*)::int AS total
         FROM staff_leave_requests
         WHERE institution_id = $1::uuid
           AND status = 'PENDING'`,
        [scoped.institutionId]
      )
    ]);
    const qCount = Number(((qPending.rows[0] as { total?: number } | undefined) || {}).total || 0);
    const eCount = Number(((ePending.rows[0] as { total?: number } | undefined) || {}).total || 0);
    const lCount = Number(((leavePending.rows[0] as { total?: number } | undefined) || {}).total || 0);
    if (qCount > 0) rows.push(buildTaskRow({ taskType: 'QUALIFICATION_APPROVALS', count: qCount, label: `${qCount} qualification approval(s) pending`, now, state: taskStateMap.get('QUALIFICATION_APPROVALS') }));
    if (eCount > 0) rows.push(buildTaskRow({ taskType: 'EXPERIENCE_APPROVALS', count: eCount, label: `${eCount} experience approval(s) pending`, now, state: taskStateMap.get('EXPERIENCE_APPROVALS') }));
    if (lCount > 0) rows.push(buildTaskRow({ taskType: 'LEAVE_APPROVALS', count: lCount, label: `${lCount} leave request(s) pending`, now, state: taskStateMap.get('LEAVE_APPROVALS') }));
    return { ok: true, rows };
  }

  const ownStaffId = await resolveOwnStaffId({ access: resolved.access, institutionId: scoped.institutionId });
  if (!ownStaffId) return { ok: true, rows: [] };
  const [pendingQ, pendingE, pendingL] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM staff_qualification_change_requests
       WHERE staff_id = $1::uuid
         AND status = 'PENDING'`,
      [ownStaffId]
    ),
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM staff_experience_change_requests
       WHERE staff_id = $1::uuid
         AND status = 'PENDING'`,
      [ownStaffId]
    ),
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM staff_leave_requests
       WHERE staff_id = $1::uuid
         AND status = 'PENDING'`,
      [ownStaffId]
    )
  ]);
  const qCount = Number(((pendingQ.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const eCount = Number(((pendingE.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const lCount = Number(((pendingL.rows[0] as { total?: number } | undefined) || {}).total || 0);
  if (qCount > 0) rows.push(buildTaskRow({ taskType: 'MY_QUALIFICATION_REQUESTS', count: qCount, label: `${qCount} qualification request(s) pending`, now, state: taskStateMap.get('MY_QUALIFICATION_REQUESTS') }));
  if (eCount > 0) rows.push(buildTaskRow({ taskType: 'MY_EXPERIENCE_REQUESTS', count: eCount, label: `${eCount} experience request(s) pending`, now, state: taskStateMap.get('MY_EXPERIENCE_REQUESTS') }));
  if (lCount > 0) rows.push(buildTaskRow({ taskType: 'MY_LEAVE_REQUESTS', count: lCount, label: `${lCount} leave request(s) pending`, now, state: taskStateMap.get('MY_LEAVE_REQUESTS') }));

  const profileTask = await buildMyProfileCompletenessTask({
    ownStaffId,
    now,
    state: taskStateMap.get('MY_PROFILE_COMPLETION')
  });
  if (profileTask) rows.push(profileTask);

  return { ok: true, rows };
}

type UserTaskState = { isDone: boolean; snoozeUntil: Date | null };

async function loadTaskStateMap(input: {
  accountId: string;
  institutionId: string;
}): Promise<Map<string, UserTaskState>> {
  const map = new Map<string, UserTaskState>();
  if (!input.accountId || !input.institutionId) return map;
  const out = await db.query(
    `SELECT task_type, is_done, snooze_until
     FROM user_task_states
     WHERE account_id = $1::uuid
       AND institution_id = $2::uuid`,
    [input.accountId, input.institutionId]
  );
  for (const row of out.rows as Array<{ task_type?: string; is_done?: boolean; snooze_until?: string | null }>) {
    const key = cleanText(row.task_type).toUpperCase();
    if (!key) continue;
    map.set(key, {
      isDone: Boolean(row.is_done),
      snoozeUntil: row.snooze_until ? new Date(row.snooze_until) : null
    });
  }
  return map;
}

function taskMeta(taskType: string, now: Date) {
  const key = cleanText(taskType).toUpperCase();
  const isApprovalTask = key.includes('APPROVAL');
  const isPersonal = key.startsWith('MY_');
  const canManageTask = isPersonal && !isApprovalTask;
  const dueDays = key === 'MY_PROFILE_COMPLETION' ? 5 : key.includes('LEAVE') ? 1 : key.includes('QUALIFICATION') || key.includes('EXPERIENCE') ? 2 : 3;
  const dueDate = new Date(now.getTime());
  dueDate.setDate(dueDate.getDate() + dueDays);
  const priority = key.includes('LEAVE') ? 'HIGH' : key.includes('QUALIFICATION') || key.includes('EXPERIENCE') ? 'MEDIUM' : 'LOW';
  return {
    priority,
    dueDateIso: dueDate.toISOString(),
    dueDays,
    isApprovalTask,
    canMarkDone: canManageTask,
    canSnooze: canManageTask
  };
}

function buildTaskRow(input: {
  taskType: string;
  count: number;
  label: string;
  now: Date;
  state?: UserTaskState;
}): Record<string, unknown> {
  const meta = taskMeta(input.taskType, input.now);
  const snoozed = Boolean(input.state?.snoozeUntil && input.state.snoozeUntil.getTime() > input.now.getTime());
  const done = Boolean(input.state?.isDone);
  return {
    taskType: input.taskType,
    count: input.count,
    label: input.label,
    priority: meta.priority,
    dueDate: meta.dueDateIso,
    dueInDays: meta.dueDays,
    isApprovalTask: meta.isApprovalTask,
    canMarkDone: meta.canMarkDone,
    canSnooze: meta.canSnooze,
    done,
    snoozedUntil: input.state?.snoozeUntil ? input.state.snoozeUntil.toISOString() : null,
    visible: !done && !snoozed
  };
}

async function buildMyProfileCompletenessTask(input: {
  ownStaffId: string;
  now: Date;
  state?: UserTaskState;
}): Promise<Record<string, unknown> | null> {
  const out = await db.query(
    `SELECT
       s.date_of_birth::text AS date_of_birth,
       s.gender,
       COALESCE(sc.email_personal, '') AS email_personal,
       COALESCE(sc.current_address_line1, '') AS address_line1,
       COALESCE(sc.current_city, '') AS city,
       COALESCE(sc.current_state, '') AS state,
       COALESCE(sc.current_pincode, '') AS pincode,
       COALESCE(sc.current_country, '') AS country
     FROM staff s
     JOIN staff_contacts sc ON sc.staff_id = s.id
     WHERE s.id = $1::uuid
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [input.ownStaffId]
  );
  const row = (out.rows[0] as Record<string, unknown> | undefined) || null;
  if (!row) return null;
  let missing = 0;
  if (!cleanText(row.date_of_birth)) missing += 1;
  if (!cleanText(row.gender)) missing += 1;
  if (!cleanText(row.email_personal)) missing += 1;
  if (!cleanText(row.address_line1)) missing += 1;
  if (!cleanText(row.city)) missing += 1;
  if (!cleanText(row.state)) missing += 1;
  if (!cleanText(row.pincode)) missing += 1;
  if (!cleanText(row.country)) missing += 1;
  if (missing <= 0) return null;
  return buildTaskRow({
    taskType: 'MY_PROFILE_COMPLETION',
    count: missing,
    label: `Complete profile (${missing} field${missing > 1 ? 's' : ''} missing)`,
    now: input.now,
    state: input.state
  });
}

export async function updateMyTaskState(input: {
  token: string;
  institutionId?: string;
  taskType: string;
  action: 'DONE' | 'SNOOZE' | 'RESET';
  snoozeUntil?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token), targetInstitutionId: input.institutionId, hrScope: ['STAFF_MANAGEMENT']
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const accountId = cleanText(resolved.access.accountId);
  if (!accountId) return { ok: false, error: 'Account context is required' };
  const taskType = cleanText(input.taskType).toUpperCase();
  if (!taskType.startsWith('MY_')) return { ok: false, error: 'Only personal tasks can be updated' };
  const meta = taskMeta(taskType, new Date());
  if (meta.isApprovalTask) return { ok: false, error: 'Approval tasks cannot be marked done or snoozed' };

  if (input.action === 'DONE') {
    await db.query(
      `INSERT INTO user_task_states (account_id, institution_id, task_type, is_done, done_at, snooze_until, updated_at)
       VALUES ($1::uuid, $2::uuid, $3, TRUE, NOW(), NULL, NOW())
       ON CONFLICT (account_id, institution_id, task_type)
       DO UPDATE SET is_done = TRUE, done_at = NOW(), snooze_until = NULL, updated_at = NOW()`,
      [accountId, scoped.institutionId, taskType]
    );
    return { ok: true };
  }

  if (input.action === 'SNOOZE') {
    const snoozeUntil = cleanText(input.snoozeUntil);
    if (!snoozeUntil) return { ok: false, error: 'snoozeUntil is required for snooze action' };
    await db.query(
      `INSERT INTO user_task_states (account_id, institution_id, task_type, is_done, done_at, snooze_until, updated_at)
       VALUES ($1::uuid, $2::uuid, $3, FALSE, NULL, $4::timestamptz, NOW())
       ON CONFLICT (account_id, institution_id, task_type)
       DO UPDATE SET is_done = FALSE, done_at = NULL, snooze_until = $4::timestamptz, updated_at = NOW()`,
      [accountId, scoped.institutionId, taskType, snoozeUntil]
    );
    return { ok: true };
  }

  await db.query(
    `DELETE FROM user_task_states
     WHERE account_id = $1::uuid
       AND institution_id = $2::uuid
       AND task_type = $3`,
    [accountId, scoped.institutionId, taskType]
  );
  return { ok: true };
}
