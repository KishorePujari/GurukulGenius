import { db } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

const VIEW_ANY = ['hr.view', 'hr.manage', 'payroll.view', 'payroll.manage', 'access_control.manage'];
const MANAGE_ANY = ['hr.manage', 'payroll.manage', 'access_control.manage'];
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
    panRegex: '^[A-Z]{5}[0-9]{4}[A-Z]{1}$',
    aadhaarRegex: '^[0-9]{12}$',
    emailRegex: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
    maskAadhaarInUi: true,
    mandatoryDocs: { TEACHING: [], NON_TEACHING: [] }
  };
}

function toDocCodes(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out = input
    .map((value) => cleanText(value).toUpperCase())
    .filter(Boolean);
  return Array.from(new Set(out));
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
    `SELECT staff_code
     FROM hr_staff_profiles
     WHERE institution_id = $1::uuid
       AND staff_code ~* '^STF[0-9]+$'`,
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
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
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

  const [institutionsRes, campusesRes, departmentsRes, designationsRes, rolesRes] = await Promise.all([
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
  roleCode?: string;
  sortBy?: string;
  sortDir?: string;
}): Promise<StaffListResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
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
    CODE: 's.staff_code',
    NAME: 's.full_name',
    MOBILE: 's.mobile_number',
    TYPE: 's.staff_type',
    CAMPUS: 'c.name',
    DEPARTMENT: 'pd.department_name',
    DESIGNATION: 'pg.designation_name',
    SERVICE: 's.joining_date',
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
      `(LOWER(COALESCE(s.staff_code, '')) LIKE $${idx}
        OR LOWER(COALESCE(s.full_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(s.mobile_number, '')) LIKE $${idx}
        OR LOWER(COALESCE(pd.department_name, '')) LIKE $${idx}
        OR LOWER(COALESCE(pg.designation_name, '')) LIKE $${idx})`
    );
  }
  if (campusId) {
    params.push(campusId);
    where.push(`s.campus_id = $${params.length}::uuid`);
  }
  if (staffType === 'TEACHING' || staffType === 'NON_TEACHING') {
    params.push(staffType);
    where.push(`s.staff_type = $${params.length}`);
  }
  if (typeof input.isActive === 'boolean') {
    params.push(input.isActive);
    where.push(`s.is_active = $${params.length}`);
  }
  if (roleCode) {
    params.push(roleCode);
    where.push(`s.role_code = $${params.length}`);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM hr_staff_profiles s
     LEFT JOIN campuses c ON c.id = s.campus_id
     LEFT JOIN product_departments pd ON pd.id = s.department_id
     LEFT JOIN product_designations pg ON pg.id = s.designation_id
     ${whereSql}`,
    params
  );
  const total = Number(((countRes.rows[0] as { total?: number } | undefined)?.total) || 0);

  const listParams = [...params, pageSize, offset];
  const listRes = await db.query(
    `SELECT
       s.id::text AS id,
       s.staff_code,
       s.full_name,
       s.mobile_number,
       s.staff_type,
       s.campus_id::text AS campus_id,
       c.name AS campus_name,
       s.department_id::text AS department_id,
       pd.department_name,
       s.designation_id::text AS designation_id,
       pg.designation_name,
       s.role_code,
       COALESCE(r.role_name, s.role_code) AS role_name,
       s.joining_date::text AS joining_date,
       (COALESCE(s.salary_basic, 0) + COALESCE(s.salary_da, 0) + COALESCE(s.salary_ta, 0) + COALESCE(s.salary_hra, 0) + COALESCE(s.salary_other_allowance, 0))::numeric(12,2) AS salary_gross,
       s.is_active,
       s.updated_at::text AS updated_at
     FROM hr_staff_profiles s
     LEFT JOIN campuses c ON c.id = s.campus_id
     LEFT JOIN product_departments pd ON pd.id = s.department_id
     LEFT JOIN product_designations pg ON pg.id = s.designation_id
     LEFT JOIN roles r ON r.role_code = s.role_code
     ${whereSql}
     ORDER BY ${sortBy} ${sortDir}, s.staff_code ASC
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
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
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
  if (!/^\d{10}$/.test(mobileNumber)) return { ok: false, error: 'Valid 10-digit mobileNumber is required' };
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
        `SELECT staff_code
         FROM hr_staff_profiles
         WHERE id = $1::uuid
           AND institution_id = $2::uuid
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

  if (staffId) {
    const out = await db.query(
      `UPDATE hr_staff_profiles
       SET staff_code = $1,
           campus_id = NULLIF($2, '')::uuid,
           mobile_number = $3,
           first_name = $4,
           middle_name = $5,
           last_name = $6,
           full_name = $7,
           staff_type = $8,
           employment_type = $9,
           department_id = NULLIF($10, '')::uuid,
           designation_id = NULLIF($11, '')::uuid,
           role_code = $12,
           joining_date = NULLIF($13, '')::date,
           experience_years = $14,
           date_of_birth = NULLIF($15, '')::date,
           gender = $16,
           email = $17,
           address_line1 = $18,
           address_line2 = $19,
           city = $20,
           state = $21,
           postal_code = $22,
           country = $23,
           emergency_contact_name = $24,
           emergency_contact_mobile = $25,
           aadhaar_number = $26,
           pf_number = $27,
           esi_number = $28,
           pan_number = $29,
           bank_account_name = $30,
           bank_account_number = $31,
           bank_ifsc = $32,
           bank_name = $33,
           bank_branch = $34,
           salary_basic = $35,
           salary_da = $36,
           salary_ta = $37,
           salary_hra = $38,
           salary_other_allowance = $39,
           salary_deduction_pf = $40,
           salary_deduction_other = $41,
           is_active = $42,
           updated_by = NULLIF($43, '')::uuid,
           updated_at = NOW()
       WHERE id = $44::uuid
         AND institution_id = $45::uuid
       RETURNING id::text AS id, staff_code`,
      [
        payload.staffCode,
        payload.campusId,
        payload.mobileNumber,
        payload.firstName,
        payload.middleName,
        payload.lastName,
        payload.fullName,
        payload.staffType,
        payload.employmentType,
        payload.departmentId,
        payload.designationId,
        payload.roleCode,
        payload.joiningDate,
        payload.experienceYears,
        payload.dateOfBirth,
        payload.gender,
        payload.email,
        payload.addressLine1,
        payload.addressLine2,
        payload.city,
        payload.state,
        payload.postalCode,
        payload.country,
        payload.emergencyContactName,
        payload.emergencyContactMobile,
        payload.aadhaarNumber,
        payload.pfNumber,
        payload.esiNumber,
        payload.panNumber,
        payload.bankAccountName,
        payload.bankAccountNumber,
        payload.bankIfsc,
        payload.bankName,
        payload.bankBranch,
        payload.salaryBasic,
        payload.salaryDa,
        payload.salaryTa,
        payload.salaryHra,
        payload.salaryOtherAllowance,
        payload.salaryDeductionPf,
        payload.salaryDeductionOther,
        payload.isActive,
        payload.updatedBy,
        staffId,
        institutionId
      ]
    );
    const row = (out.rows[0] as { id?: string; staff_code?: string } | undefined) || null;
    if (!row?.id) return { ok: false, error: 'Staff not found for update' };
    return { ok: true, id: String(row.id), staffCode: String(row.staff_code || payload.staffCode) };
  }

  const out = await db.query(
    `INSERT INTO hr_staff_profiles (
      institution_id, campus_id, staff_code, mobile_number, first_name, middle_name, last_name, full_name,
      staff_type, employment_type, department_id, designation_id, role_code, joining_date, experience_years,
      date_of_birth, gender, email, address_line1, address_line2, city, state, postal_code, country,
      emergency_contact_name, emergency_contact_mobile, aadhaar_number, pf_number, esi_number, pan_number,
      bank_account_name, bank_account_number, bank_ifsc, bank_name, bank_branch,
      salary_basic, salary_da, salary_ta, salary_hra, salary_other_allowance,
      salary_deduction_pf, salary_deduction_other, is_active, created_by, updated_by
    ) VALUES (
      $1::uuid, NULLIF($2, '')::uuid, $3, $4, $5, $6, $7, $8,
      $9, $10, NULLIF($11, '')::uuid, NULLIF($12, '')::uuid, $13, NULLIF($14, '')::date, $15,
      NULLIF($16, '')::date, $17, $18, $19, $20, $21, $22, $23, $24,
      $25, $26, $27, $28, $29, $30,
      $31, $32, $33, $34, $35,
      $36, $37, $38, $39, $40,
      $41, $42, $43, NULLIF($44, '')::uuid, NULLIF($44, '')::uuid
    )
    RETURNING id::text AS id, staff_code`,
    [
      payload.institutionId,
      payload.campusId,
      payload.staffCode,
      payload.mobileNumber,
      payload.firstName,
      payload.middleName,
      payload.lastName,
      payload.fullName,
      payload.staffType,
      payload.employmentType,
      payload.departmentId,
      payload.designationId,
      payload.roleCode,
      payload.joiningDate,
      payload.experienceYears,
      payload.dateOfBirth,
      payload.gender,
      payload.email,
      payload.addressLine1,
      payload.addressLine2,
      payload.city,
      payload.state,
      payload.postalCode,
      payload.country,
      payload.emergencyContactName,
      payload.emergencyContactMobile,
      payload.aadhaarNumber,
      payload.pfNumber,
      payload.esiNumber,
      payload.panNumber,
      payload.bankAccountName,
      payload.bankAccountNumber,
      payload.bankIfsc,
      payload.bankName,
      payload.bankBranch,
      payload.salaryBasic,
      payload.salaryDa,
      payload.salaryTa,
      payload.salaryHra,
      payload.salaryOtherAllowance,
      payload.salaryDeductionPf,
      payload.salaryDeductionOther,
      payload.isActive,
      payload.updatedBy
    ]
  );

  const row = (out.rows[0] as { id?: string; staff_code?: string } | undefined) || null;
  if (!row?.id) return { ok: false, error: 'Failed to create staff profile' };
  return { ok: true, id: String(row.id), staffCode: String(row.staff_code || payload.staffCode) };
}

export async function setStaffActive(input: {
  token: string;
  institutionId?: string;
  staffId: string;
  isActive: boolean;
}): Promise<StaffStatusResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not authorized to manage staff' };

  const scoped = scopeForInstitution(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const out = await db.query(
    `UPDATE hr_staff_profiles
     SET is_active = $1,
         updated_by = NULLIF($2, '')::uuid,
         updated_at = NOW()
     WHERE id = $3::uuid
       AND institution_id = $4::uuid
     RETURNING id::text AS id`,
    [Boolean(input.isActive), resolved.access.accountId, cleanText(input.staffId), scoped.institutionId]
  );
  const row = (out.rows[0] as { id?: string } | undefined) || null;
  if (!row?.id) return { ok: false, error: 'Staff not found for status update' };
  return { ok: true };
}

export async function loadStaffValidationRules(input: {
  token: string;
  institutionId?: string;
}): Promise<StaffValidationResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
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
       pan_regex,
       aadhaar_regex,
       email_regex,
       mask_aadhaar_in_ui,
       mandatory_docs_json
     FROM hr_staff_validation_rules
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
  panRegex?: string;
  aadhaarRegex?: string;
  emailRegex?: string;
  maskAadhaarInUi?: boolean;
  mandatoryDocs?: Record<string, unknown>;
}): Promise<StaffValidationSaveResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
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
    `INSERT INTO hr_staff_validation_rules (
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
      $12, $13, $14, $15,
      $16::jsonb,
      TRUE,
      NULLIF($17, '')::uuid,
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
