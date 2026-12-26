import { db } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';

export type MasterCatalogType =
  | 'boards'
  | 'countries'
  | 'states'
  | 'courses'
  | 'departments'
  | 'designations'
  | 'subjects'
  | 'qualifications'
  | 'roles';

type MasterCatalogRow = {
  id: string;
  code?: string;
  name: string;
  description?: string;
  roleScope?: string;
  countryCode?: string;
  countryName?: string;
  qualificationLevel?: string | null;
  sortOrder: number;
  isActive: boolean;
  defaultRoleCodes?: string[];
  updatedAt?: string | null;
};

type ListCatalogResult =
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: MasterCatalogRow[];
      nextSortOrder?: number;
    }
  | { ok: false; error: string };

type UpsertCatalogResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

type RoleOption = {
  roleCode: string;
  roleName: string;
  roleScope: string;
};

type RoleOptionsResult =
  | { ok: true; roles: RoleOption[] }
  | { ok: false; error: string };

const VIEW_ANY = ['masters.view', 'masters.manage', 'access_control.manage'];
const MANAGE_ANY = ['masters.manage', 'access_control.manage'];
const ROLE_SCOPE_VALUES = new Set(['COMPANY', 'INSTITUTION', 'CAMPUS', 'USER']);
const QUALIFICATION_LEVELS = new Set(['GRADUATE', 'POST_GRADUATE', 'DIPLOMA', 'DOCTORATE', 'OTHER']);
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizeCode(value: unknown, fallback: string): string {
  const raw = cleanText(value).toUpperCase();
  if (CODE_PATTERN.test(raw)) return raw;
  const fromText = raw.replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const out = fromText || fallback;
  return CODE_PATTERN.test(out) ? out : fallback;
}

function normalizeSortOrder(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 100;
  return Math.max(0, Math.min(9999, Math.trunc(n)));
}

function normalizeIsActive(value: unknown, fallback = true): boolean {
  if (value === undefined || value === null) return fallback;
  return Boolean(value);
}

function normalizeQualificationLevel(value: unknown): string {
  const level = cleanText(value).toUpperCase();
  return QUALIFICATION_LEVELS.has(level) ? level : 'OTHER';
}

function isGlobalMasterType(type: MasterCatalogType): boolean {
  return type === 'boards' || type === 'countries' || type === 'states' || type === 'departments' || type === 'designations' || type === 'qualifications' || type === 'roles';
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, MANAGE_ANY);
}

export function catalogAccess(access:TenantAccessProfile,type:MasterCatalogType){
  if(isGlobalMasterType(type))return {view:canView(access),manage:canManage(access)&&access.isCompanyRole};
  if(access.disabledFeatures.has('ACADEMICS_MANAGEMENT'))return {view:false,manage:false};
  const manage=access.roleCode!=='CAMPUS_ADMIN'&&(canManage(access)||access.permissions.includes(type+'.manage'));
  return {view:manage||canView(access)||hasAnyPermission(access.permissions,['academics.view','academics.manage']),manage};
}

function resolveInstitutionScope(
  access: TenantAccessProfile,
  requestedInstitutionId?: string
): { ok: true; institutionId: string } | { ok: false; error: string } {
  const requested = cleanText(requestedInstitutionId);
  if (access.isCompanyRole) {
    const institutionId = requested || cleanText(access.tenantId);
    if (!institutionId) return { ok: false, error: 'institutionId is required' };
    return { ok: true, institutionId };
  }
  const actorInstitution = cleanText(access.tenantId);
  if (!actorInstitution) return { ok: false, error: 'Institution context is required' };
  if (requested && requested !== actorInstitution) {
    return { ok: false, error: 'Not authorized for institution' };
  }
  return { ok: true, institutionId: actorInstitution };
}

function errorStatus(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export async function listMasterCatalog(input: {
  token: string;
  type: MasterCatalogType;
  institutionId?: string;
  countryCode?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
}): Promise<ListCatalogResult> {
  const resolved = await resolveTenantAccessFromToken({token:cleanText(input.token),
    targetInstitutionId:isGlobalMasterType(input.type)?undefined:input.institutionId});
  if (!resolved.ok) return errorStatus(resolved.error);
  const rights=catalogAccess(resolved.access,input.type);
  if (!rights.view) return errorStatus('Not allowed to view masters');

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(5, Math.min(100, Number(input.pageSize || 10)));
  const offset = (page - 1) * pageSize;
  const search = cleanText(input.search).toLowerCase();
  const canManageCatalog = rights.manage;

  if (input.type === 'roles') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can access role catalog');
    const where: string[] = [];
    const params: unknown[] = [];
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`(LOWER(role_code) LIKE $${idx} OR LOWER(role_name) LIKE $${idx} OR LOWER(role_scope) LIKE $${idx})`);
    }
    if (typeof input.isActive === 'boolean') {
      params.push(input.isActive);
      where.push(`is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM roles ${whereSql}`, params);
    const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

    params.push(pageSize, offset);
    const listResult = await db.query(
      `SELECT id::text, role_code, role_name, role_scope, is_active, updated_at
       FROM roles
       ${whereSql}
       ORDER BY LOWER(role_name) ASC, role_code ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return {
      ok: true,
      canManage: canManageCatalog && resolved.access.isCompanyRole,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id || ''),
        code: String(row.role_code || ''),
        name: String(row.role_name || ''),
        roleScope: String(row.role_scope || ''),
        sortOrder: 100,
        isActive: Boolean(row.is_active),
        updatedAt: row.updated_at ? String(row.updated_at) : null
      }))
    };
  }

  if (input.type === 'departments' || input.type === 'designations') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can access this catalog');
    const isDesignation = input.type === 'designations';
    const table = isDesignation ? 'product_designations' : 'product_departments';
    const codeCol = isDesignation ? 'designation_code' : 'department_code';
    const nameCol = isDesignation ? 'designation_name' : 'department_name';

    const where: string[] = [];
    const params: unknown[] = [];
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`LOWER(COALESCE(${codeCol}, '') || ' ' || COALESCE(${nameCol}, '')) LIKE $${idx}`);
    }
    if (typeof input.isActive === 'boolean') {
      params.push(input.isActive);
      where.push(`is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM ${table} ${whereSql}`, params);
    const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

    if (isDesignation) {
      params.push(pageSize, offset);
      const listResult = await db.query(
        `SELECT
           d.id::text AS id,
           d.designation_code AS code,
           d.designation_name AS name,
           d.sort_order,
           d.is_active,
           d.updated_at,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT r.role_code), NULL) AS default_role_codes
         FROM product_designations d
         LEFT JOIN product_designation_default_roles pdr
           ON pdr.designation_id = d.id
          AND pdr.is_active = TRUE
         LEFT JOIN roles r
           ON r.id = pdr.role_id
          AND r.is_active = TRUE
         ${whereSql}
         GROUP BY d.id
         ORDER BY LOWER(d.designation_name) ASC, d.designation_code ASC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      return {
        ok: true,
        canManage: canManageCatalog && resolved.access.isCompanyRole,
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
          id: String(row.id || ''),
          code: String(row.code || ''),
          name: String(row.name || ''),
          sortOrder: Number(row.sort_order || 100),
          isActive: Boolean(row.is_active),
          defaultRoleCodes: Array.isArray(row.default_role_codes)
            ? row.default_role_codes.map((x) => String(x || ''))
            : [],
          updatedAt: row.updated_at ? String(row.updated_at) : null
        }))
      };
    }

    params.push(pageSize, offset);
    const listResult = await db.query(
      `SELECT
         id::text,
         ${codeCol} AS code,
         ${nameCol} AS name,
         sort_order,
         is_active,
         updated_at
       FROM ${table}
       ${whereSql}
       ORDER BY LOWER(${nameCol}) ASC, ${codeCol} ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      ok: true,
      canManage: canManageCatalog && resolved.access.isCompanyRole,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id || ''),
        code: String(row.code || ''),
        name: String(row.name || ''),
        sortOrder: Number(row.sort_order || 100),
        isActive: Boolean(row.is_active),
        updatedAt: row.updated_at ? String(row.updated_at) : null
      }))
    };
  }

  if (input.type === 'boards') {
    const where: string[] = [];
    const params: unknown[] = [];
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`LOWER(COALESCE(board_code, '') || ' ' || COALESCE(board_name, '') || ' ' || COALESCE(description, '')) LIKE $${idx}`);
    }
    if (typeof input.isActive === 'boolean') {
      params.push(input.isActive);
      where.push(`is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM product_boards ${whereSql}`, params);
    const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

    params.push(pageSize, offset);
    const listResult = await db.query(
      `SELECT id::text, board_code AS code, board_name AS name, COALESCE(description, '') AS description, sort_order, is_active, updated_at
       FROM product_boards
       ${whereSql}
       ORDER BY LOWER(board_name) ASC, board_code ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      ok: true,
      canManage: canManageCatalog && resolved.access.isCompanyRole,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id || ''),
        code: String(row.code || ''),
        name: String(row.name || ''),
        description: row.description ? String(row.description) : undefined,
        sortOrder: Number(row.sort_order || 100),
        isActive: Boolean(row.is_active),
        updatedAt: row.updated_at ? String(row.updated_at) : null
      }))
    };
  }

  if (input.type === 'countries') {
    const where: string[] = [];
    const params: unknown[] = [];
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`LOWER(COALESCE(country_code, '') || ' ' || COALESCE(country_name, '')) LIKE $${idx}`);
    }
    if (typeof input.isActive === 'boolean') {
      params.push(input.isActive);
      where.push(`is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM product_countries ${whereSql}`, params);
    const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

    params.push(pageSize, offset);
    const listResult = await db.query(
      `SELECT id::text, country_code AS code, country_name AS name, sort_order, is_active, updated_at
       FROM product_countries
       ${whereSql}
       ORDER BY sort_order ASC, LOWER(country_name) ASC, country_code ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      ok: true,
      canManage: canManageCatalog && resolved.access.isCompanyRole,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id || ''),
        code: String(row.code || ''),
        name: String(row.name || ''),
        sortOrder: Number(row.sort_order || 100),
        isActive: Boolean(row.is_active),
        updatedAt: row.updated_at ? String(row.updated_at) : null
      }))
    };
  }

  if (input.type === 'states') {
    const where: string[] = [];
    const params: unknown[] = [];
    const countryCode = cleanText(input.countryCode).toUpperCase();
    if (countryCode) {
      params.push(countryCode);
      where.push(`s.country_code = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`LOWER(COALESCE(s.state_code, '') || ' ' || COALESCE(s.state_name, '') || ' ' || COALESCE(c.country_name, '')) LIKE $${idx}`);
    }
    if (typeof input.isActive === 'boolean') {
      params.push(input.isActive);
      where.push(`s.is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countResult = await db.query(
      `SELECT COUNT(*)::int AS total
       FROM product_states s
       JOIN product_countries c ON c.country_code = s.country_code
       ${whereSql}`,
      params
    );
    const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

    params.push(pageSize, offset);
    const listResult = await db.query(
      `SELECT
         s.id::text,
         s.country_code,
         c.country_name,
         s.state_code AS code,
         s.state_name AS name,
         s.sort_order,
         s.is_active,
         s.updated_at
       FROM product_states s
       JOIN product_countries c ON c.country_code = s.country_code
       ${whereSql}
       ORDER BY s.country_code ASC, s.sort_order ASC, LOWER(s.state_name) ASC, s.state_code ASC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      ok: true,
      canManage: canManageCatalog && resolved.access.isCompanyRole,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id || ''),
        code: String(row.code || ''),
        name: String(row.name || ''),
        countryCode: String(row.country_code || ''),
        countryName: String(row.country_name || ''),
        sortOrder: Number(row.sort_order || 100),
        isActive: Boolean(row.is_active),
        updatedAt: row.updated_at ? String(row.updated_at) : null
      }))
    };
  }

  if (input.type === 'qualifications') {
    const where: string[] = [];
    const params: unknown[] = [];
    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      where.push(`LOWER(COALESCE(qualification_name, '') || ' ' || COALESCE(qualification_level, '')) LIKE $${idx}`);
    }
    if (typeof input.isActive === 'boolean') {
      params.push(input.isActive);
      where.push(`is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countResult = await db.query(`SELECT COUNT(*)::int AS total FROM product_qualifications ${whereSql}`, params);
    const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

    params.push(pageSize, offset);
    const listResult = await db.query(
      `SELECT id::text, qualification_name AS name, qualification_level, sort_order, is_active, updated_at
       FROM product_qualifications
       ${whereSql}
       ORDER BY LOWER(qualification_name) ASC, id DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    return {
      ok: true,
      canManage: canManageCatalog,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
        id: String(row.id || ''),
        name: String(row.name || ''),
        qualificationLevel: row.qualification_level ? String(row.qualification_level) : null,
        sortOrder: Number(row.sort_order || 100),
        isActive: Boolean(row.is_active),
        updatedAt: row.updated_at ? String(row.updated_at) : null
      }))
    };
  }

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return errorStatus(scoped.error);

  const baseWhere: string[] = ['institution_id = $1::uuid'];
  const params: unknown[] = [scoped.institutionId];
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    if (input.type === 'courses') {
      baseWhere.push(`LOWER(COALESCE(course_code, '') || ' ' || COALESCE(course_name, '') || ' ' || COALESCE(description, '')) LIKE $${idx}`);
    } else {
      baseWhere.push(`LOWER(COALESCE(subject_name, '')) LIKE $${idx}`);
    }
  }
  if (typeof input.isActive === 'boolean') {
    params.push(input.isActive);
    baseWhere.push(`is_active = $${params.length}`);
  }
  const whereSql = `WHERE ${baseWhere.join(' AND ')}`;

  let countSql = '';
  let listSql = '';
  if (input.type === 'courses') {
    const coursesWhereSql = `WHERE ${baseWhere
      .map((part) =>
        part
          .replace(/\binstitution_id\b/g, 'c.institution_id')
          .replace(/\bis_active\b/g, 'c.is_active')
          .replace(/\bcourse_code\b/g, 'c.course_code')
          .replace(/\bcourse_name\b/g, 'c.course_name')
          .replace(/\bdescription\b/g, 'c.description')
      )
      .join(' AND ')}`;
    countSql = `SELECT COUNT(*)::int AS total FROM institution_courses ${whereSql}`;
    params.push(pageSize, offset);
    listSql = `SELECT
                 c.id::text,
                 c.course_code AS code,
                 c.course_name AS name,
                 COALESCE(c.description, '') AS description,
                 c.sort_order,
                 c.is_active,
                 c.updated_at,
                 c.attendance_policy_id::text AS attendance_policy_id,
                 COALESCE(ap.policy_name, '') AS attendance_policy_name
               FROM institution_courses c
               LEFT JOIN attendance_policies ap ON ap.id = c.attendance_policy_id
               ${coursesWhereSql}
               ORDER BY c.sort_order ASC, LOWER(c.course_name) ASC, c.course_code ASC
               LIMIT $${params.length - 1} OFFSET $${params.length}`;
  } else {
    countSql = `SELECT COUNT(*)::int AS total FROM institution_subjects ${whereSql}`;
    params.push(pageSize, offset);
    listSql = `SELECT id::text, subject_name AS name, sort_order, is_active, updated_at
               FROM institution_subjects
               ${whereSql}
               ORDER BY LOWER(subject_name) ASC, id DESC
               LIMIT $${params.length - 1} OFFSET $${params.length}`;
  }

  const countParams = params.slice(0, params.length - 2);
  const countResult = await db.query(countSql, countParams);
  const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);
  const listResult = await db.query(listSql, params);

  let nextSortOrder: number | undefined;
  if (input.type === 'courses') {
    const maxSortResult = await db.query(
      `SELECT COALESCE(MAX(sort_order), 99)::int + 1 AS next_sort_order
       FROM institution_courses
       WHERE institution_id = $1::uuid`,
      [scoped.institutionId]
    );
    nextSortOrder = Number((maxSortResult.rows[0] as { next_sort_order?: number } | undefined)?.next_sort_order || 100);
  }

  return {
    ok: true,
    canManage: canManageCatalog,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    nextSortOrder,
    rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id || ''),
      code: row.code ? String(row.code) : undefined,
      name: String(row.name || ''),
      description: row.description ? String(row.description) : undefined,
      attendancePolicyId: row.attendance_policy_id ? String(row.attendance_policy_id) : '',
      attendancePolicyName: row.attendance_policy_name ? String(row.attendance_policy_name) : '',
      qualificationLevel: row.qualification_level ? String(row.qualification_level) : null,
      sortOrder: Number(row.sort_order || 100),
      isActive: Boolean(row.is_active),
      updatedAt: row.updated_at ? String(row.updated_at) : null
    }))
  };
}

export async function upsertMasterCatalog(input: {
  token: string;
  type: MasterCatalogType;
  id?: string;
  institutionId?: string;
  countryCode?: string;
  code?: string;
  name?: string;
  roleName?: string;
  roleScope?: string;
  description?: string;
  qualificationLevel?: string;
  sortOrder?: number;
  isActive?: boolean;
  defaultRoleCodes?: string[];
}): Promise<UpsertCatalogResult> {
  const resolved = await resolveTenantAccessFromToken({token:cleanText(input.token),
    targetInstitutionId:isGlobalMasterType(input.type)?undefined:input.institutionId});
  if (!resolved.ok) return errorStatus(resolved.error);
  if (!catalogAccess(resolved.access,input.type).manage) return errorStatus('Not allowed to manage masters');
  if (isGlobalMasterType(input.type) && !resolved.access.isCompanyRole)
    return errorStatus('Not allowed to manage global masters');

  const actorAccountId = cleanText(resolved.access.accountId);
  const id = cleanText(input.id);
  const sortOrder = normalizeSortOrder(input.sortOrder);
  const isActive = normalizeIsActive(input.isActive, true);

  if (input.type === 'roles') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can manage role catalog');
    const roleCode = normalizeCode(input.code, 'ROLE');
    const roleName = cleanText(input.roleName || input.name);
    const roleScope = cleanText(input.roleScope).toUpperCase();
    if (!roleCode || !CODE_PATTERN.test(roleCode)) return errorStatus('Valid role code is required');
    if (!roleName) return errorStatus('Role name is required');
    if (!ROLE_SCOPE_VALUES.has(roleScope)) return errorStatus('Valid role scope is required');

    if (id) {
      const result = await db.query(
        `UPDATE roles
         SET role_code = $2,
             role_name = $3,
             role_scope = $4,
             is_active = $5,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id::text AS id`,
        [id, roleCode, roleName, roleScope, isActive]
      );
      const outId = String((result.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('Role not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO roles
        (role_code, role_name, role_scope, is_system, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, FALSE, $4, NOW(), NOW())
       ON CONFLICT (role_code) DO UPDATE
         SET role_name = EXCLUDED.role_name,
             role_scope = EXCLUDED.role_scope,
             is_active = EXCLUDED.is_active,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [roleCode, roleName, roleScope, isActive]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  if (input.type === 'departments' || input.type === 'designations') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can manage this catalog');
    const isDesignation = input.type === 'designations';
    const table = isDesignation ? 'product_designations' : 'product_departments';
    const codeCol = isDesignation ? 'designation_code' : 'department_code';
    const nameCol = isDesignation ? 'designation_name' : 'department_name';
    const fallbackCode = isDesignation ? 'DESIGNATION' : 'DEPARTMENT';
    const code = normalizeCode(input.code || input.name, fallbackCode);
    const name = cleanText(input.name);
    if (!name) return errorStatus('Name is required');

    const client = await db.connect();
    try {
      await client.query('BEGIN');
      let outId = id;

      if (id) {
        const updateResult = await client.query(
          `UPDATE ${table}
           SET ${codeCol} = $2,
               ${nameCol} = $3,
               sort_order = $4,
               is_active = $5,
               updated_by = $6::uuid,
               updated_at = NOW()
           WHERE id = $1::uuid
           RETURNING id::text AS id`,
          [id, code, name, sortOrder, isActive, actorAccountId || null]
        );
        outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
        if (!outId) throw new Error('Record not found');
      } else {
        const insertResult = await client.query(
          `INSERT INTO ${table}
            (${codeCol}, ${nameCol}, sort_order, is_active, created_by, updated_by, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5::uuid, $5::uuid, NOW(), NOW())
           ON CONFLICT (${codeCol}) DO UPDATE
             SET ${nameCol} = EXCLUDED.${nameCol},
                 sort_order = EXCLUDED.sort_order,
                 is_active = EXCLUDED.is_active,
                 updated_by = EXCLUDED.updated_by,
                 updated_at = NOW()
           RETURNING id::text AS id`,
          [code, name, sortOrder, isActive, actorAccountId || null]
        );
        outId = String((insertResult.rows[0] as { id?: string } | undefined)?.id || '');
      }

      if (isDesignation && outId) {
        await client.query(`DELETE FROM product_designation_default_roles WHERE designation_id = $1::uuid`, [outId]);
        const roleCodes = Array.from(
          new Set(
            (Array.isArray(input.defaultRoleCodes) ? input.defaultRoleCodes : [])
              .map((item) => cleanText(item).toUpperCase())
              .filter(Boolean)
          )
        );
        for (const roleCode of roleCodes) {
          await client.query(
            `INSERT INTO product_designation_default_roles
              (designation_id, role_id, is_active, created_by, updated_by, created_at, updated_at)
             SELECT $1::uuid, r.id, TRUE, $2::uuid, $2::uuid, NOW(), NOW()
             FROM roles r
             WHERE r.role_code = $3
               AND r.is_active = TRUE
             ON CONFLICT (designation_id, role_id) DO UPDATE
               SET is_active = TRUE,
                   updated_by = EXCLUDED.updated_by,
                   updated_at = NOW()`,
            [outId, actorAccountId || null, roleCode]
          );
        }
      }

      await client.query('COMMIT');
      return { ok: true, id: outId };
    } catch (error) {
      await client.query('ROLLBACK');
      return errorStatus(error instanceof Error ? error.message : 'Failed to save catalog');
    } finally {
      client.release();
    }
  }

  if (input.type === 'qualifications') {
    const name = cleanText(input.name);
    if (!name) return errorStatus('Qualification name is required');
    const qualificationLevel = normalizeQualificationLevel(input.qualificationLevel);

    if (id) {
      const updateResult = await db.query(
        `UPDATE product_qualifications
         SET qualification_level = $2,
             qualification_name = $3,
             sort_order = $4,
             is_active = $5,
             updated_by = $6::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id::text AS id`,
        [id, qualificationLevel, name, sortOrder, isActive, actorAccountId || null]
      );
      const outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('Qualification not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO product_qualifications
        (qualification_level, qualification_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5::uuid, $5::uuid, NOW(), NOW())
       ON CONFLICT (qualification_level, qualification_name) DO UPDATE
         SET sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [qualificationLevel, name, sortOrder, isActive, actorAccountId || null]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  if (input.type === 'boards') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can manage board catalog');
    const code = normalizeCode(input.code || input.name, 'BOARD');
    const name = cleanText(input.name);
    const description = cleanText(input.description) || null;
    if (!name) return errorStatus('Board name is required');

    if (id) {
      const updateResult = await db.query(
        `UPDATE product_boards
         SET board_code = $2,
             board_name = $3,
             description = $4,
             sort_order = $5,
             is_active = $6,
             updated_by = $7::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id::text AS id`,
        [id, code, name, description, sortOrder, isActive, actorAccountId || null]
      );
      const outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('Board not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO product_boards
        (board_code, board_name, description, sort_order, is_active, created_by, updated_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::uuid, $6::uuid, NOW(), NOW())
       ON CONFLICT (board_code) DO UPDATE
         SET board_name = EXCLUDED.board_name,
             description = EXCLUDED.description,
             sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [code, name, description, sortOrder, isActive, actorAccountId || null]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  if (input.type === 'countries') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can manage country catalog');
    const code = normalizeCode(input.code || input.name, 'COUNTRY').slice(0, 3);
    const name = cleanText(input.name);
    if (!name) return errorStatus('Country name is required');

    if (id) {
      const updateResult = await db.query(
        `UPDATE product_countries
         SET country_code = $2,
             country_name = $3,
             sort_order = $4,
             is_active = $5,
             updated_by = $6::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id::text AS id`,
        [id, code, name, sortOrder, isActive, actorAccountId || null]
      );
      const outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('Country not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO product_countries
        (country_code, country_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5::uuid, $5::uuid, NOW(), NOW())
       ON CONFLICT (country_code) DO UPDATE
         SET country_name = EXCLUDED.country_name,
             sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [code, name, sortOrder, isActive, actorAccountId || null]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  if (input.type === 'states') {
    if (!resolved.access.isCompanyRole) return errorStatus('Only company roles can manage state catalog');
    const countryCode = cleanText(input.countryCode).toUpperCase().slice(0, 10);
    const code = normalizeCode(input.code || input.name, 'STATE');
    const name = cleanText(input.name);
    if (!countryCode) return errorStatus('Country is required');
    if (!name) return errorStatus('State name is required');

    if (id) {
      const updateResult = await db.query(
        `UPDATE product_states
         SET country_code = $2,
             state_code = $3,
             state_name = $4,
             sort_order = $5,
             is_active = $6,
             updated_by = $7::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id::text AS id`,
        [id, countryCode, code, name, sortOrder, isActive, actorAccountId || null]
      );
      const outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('State not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO product_states
        (country_code, state_code, state_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::uuid, $6::uuid, NOW(), NOW())
       ON CONFLICT (country_code, state_code) DO UPDATE
         SET state_name = EXCLUDED.state_name,
             sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [countryCode, code, name, sortOrder, isActive, actorAccountId || null]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  if (input.type === 'courses') {
    const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
    if (!scoped.ok) return errorStatus(scoped.error);
    const institutionId = scoped.institutionId;
    const code = normalizeCode(input.code || input.name, 'COURSE');
    const name = cleanText(input.name);
    const description = cleanText(input.description) || null;
    if (!name) return errorStatus('Course name is required');

    if (id) {
      const updateResult = await db.query(
        `UPDATE institution_courses
         SET course_code = $2,
             course_name = $3,
             description = $4,
             sort_order = $5,
             is_active = $6,
             updated_by = $7::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
           AND institution_id = $8::uuid
         RETURNING id::text AS id`,
        [id, code, name, description, sortOrder, isActive, actorAccountId || null, institutionId]
      );
      const outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('Course not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO institution_courses
        (institution_id, course_code, course_name, description, sort_order, is_active, created_by, updated_by, created_at, updated_at)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::uuid, $7::uuid, NOW(), NOW())
       ON CONFLICT (institution_id, course_code) DO UPDATE
         SET course_name = EXCLUDED.course_name,
             description = EXCLUDED.description,
             sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [institutionId, code, name, description, sortOrder, isActive, actorAccountId || null]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return errorStatus(scoped.error);
  const institutionId = scoped.institutionId;

  if (input.type === 'subjects') {
    const name = cleanText(input.name);
    if (!name) return errorStatus('Subject name is required');

    if (id) {
      const updateResult = await db.query(
        `UPDATE institution_subjects
         SET subject_name = $3,
             sort_order = $4,
             is_active = $5,
             updated_by = $6::uuid,
             updated_at = NOW()
         WHERE id = $1::uuid
           AND institution_id = $2::uuid
         RETURNING id::text AS id`,
        [id, institutionId, name, sortOrder, isActive, actorAccountId || null]
      );
      const outId = String((updateResult.rows[0] as { id?: string } | undefined)?.id || '');
      if (!outId) return errorStatus('Subject not found');
      return { ok: true, id: outId };
    }

    const insertResult = await db.query(
      `INSERT INTO institution_subjects
        (institution_id, subject_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
       VALUES ($1::uuid, $2, $3, $4, $5::uuid, $5::uuid, NOW(), NOW())
       ON CONFLICT (institution_id, subject_name) DO UPDATE
         SET sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()
       RETURNING id::text AS id`,
      [institutionId, name, sortOrder, isActive, actorAccountId || null]
    );
    return { ok: true, id: String((insertResult.rows[0] as { id?: string } | undefined)?.id || '') };
  }

  return errorStatus('Unsupported master catalog type');
}

export async function listMasterRoleOptions(input: {
  token: string;
}): Promise<RoleOptionsResult> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token) });
  if (!resolved.ok) return errorStatus(resolved.error);
  if (!canView(resolved.access)) return errorStatus('Not allowed to view roles');

  const result = await db.query(
    `SELECT role_code, role_name, role_scope
     FROM roles
     WHERE is_active = TRUE
     ORDER BY role_name ASC, role_code ASC`
  );
  return {
    ok: true,
    roles: (result.rows as Array<Record<string, unknown>>).map((row) => ({
      roleCode: String(row.role_code || ''),
      roleName: String(row.role_name || row.role_code || ''),
      roleScope: String(row.role_scope || '')
    }))
  };
}

export async function mastersServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'masters-service' };
}
