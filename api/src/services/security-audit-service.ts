import { db } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function canViewAudit(access: {
  isCompanyRole: boolean;
  isInstitutionAdminRole: boolean;
  permissions: string[];
}): boolean {
  if (access.isCompanyRole || access.isInstitutionAdminRole) return true;
  return hasAnyPermission(access.permissions, ['access_control.manage']);
}

function resolveInstitutionId(access: { isCompanyRole: boolean; tenantId: string }, requested?: string): string {
  if (access.isCompanyRole) return cleanText(requested) || cleanText(access.tenantId);
  return cleanText(access.tenantId);
}

export async function listSensitiveAccessAudit(input: {
  token: string;
  institutionId?: string;
  page?: number;
  pageSize?: number;
  actionType?: string;
  fieldName?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token) });
  if (!resolved.ok) return resolved;
  if (!canViewAudit(resolved.access)) return { ok: false, error: 'Not allowed to view audit logs' };

  const institutionId = resolveInstitutionId(resolved.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(5, Math.min(100, Number(input.pageSize || 20)));
  const params: unknown[] = [institutionId];
  const whereStudents: string[] = ['s.institution_id = $1::uuid'];
  const whereStaff: string[] = ['st.institution_id = $1::uuid'];
  if(!resolved.access.isCompanyRole&&!['CHAIRMAN_FOUNDER','SUPER_ADMIN'].includes(resolved.access.roleCode)){
    params.push(resolved.access.allowedCampusIds);
    whereStudents.push('s.campus_id=ANY($2::uuid[])');
    whereStaff.push('st.primary_campus_id=ANY($2::uuid[])');
  }

  const actionType = cleanText(input.actionType).toUpperCase();
  if (actionType) {
    params.push(actionType);
    whereStudents.push(`a.action_type = $${params.length}`);
    whereStaff.push(`$${params.length} = 'READ'`);
  }
  const fieldName = cleanText(input.fieldName).toUpperCase();
  if (fieldName) {
    params.push(`%${fieldName}%`);
    whereStudents.push(`UPPER(COALESCE(a.field_name, '')) LIKE $${params.length}`);
    whereStaff.push(`UPPER(COALESCE(a2.field_name, '')) LIKE $${params.length}`);
  }
  const search = cleanText(input.search).toLowerCase();
  if (search) {
    params.push(`%${search}%`);
    whereStudents.push(`(
      LOWER(COALESCE(s.full_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(ap.display_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(aa.mobile, '')) LIKE $${params.length}
      OR LOWER(COALESCE(a.access_reason, '')) LIKE $${params.length}
    )`);
    whereStaff.push(`(
      LOWER(COALESCE(st.full_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(ap2.display_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(aa2.mobile, '')) LIKE $${params.length}
      OR LOWER(COALESCE(a2.reason, '')) LIKE $${params.length}
    )`);
  }
  const dateFrom = cleanText(input.dateFrom);
  if (dateFrom) {
    params.push(dateFrom);
    whereStudents.push(`a.created_at::date >= $${params.length}::date`);
    whereStaff.push(`a2.created_at::date >= $${params.length}::date`);
  }
  const dateTo = cleanText(input.dateTo);
  if (dateTo) {
    params.push(dateTo);
    whereStudents.push(`a.created_at::date <= $${params.length}::date`);
    whereStaff.push(`a2.created_at::date <= $${params.length}::date`);
  }

  const whereStudentsSql = `WHERE ${whereStudents.join(' AND ')}`;
  const whereStaffSql = `WHERE ${whereStaff.join(' AND ')}`;
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM (
       SELECT a.id
       FROM student_sensitive_access_audit a
       JOIN students s ON s.id = a.student_id
       LEFT JOIN auth_accounts aa ON aa.id = a.actor_account_id
       LEFT JOIN auth_profiles ap ON ap.id = a.actor_profile_id
       ${whereStudentsSql}
       UNION ALL
       SELECT a2.id
       FROM staff_audit_logs a2
       JOIN staff st ON st.id = a2.staff_id
       LEFT JOIN auth_accounts aa2 ON aa2.id = a2.actor_account_id
       LEFT JOIN auth_profiles ap2 ON ap2.id = a2.actor_profile_id
       ${whereStaffSql}
         AND a2.event_code = 'SENSITIVE_READ'
     ) x`,
    params
  );
  const total = Number((countRes.rows[0] as { total?: number } | undefined)?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;

  const listParams = [...params, pageSize, offset];
  const listRes = await db.query(
    `SELECT *
     FROM (
       SELECT
         a.id::text AS audit_id,
         'STUDENTS'::text AS module_name,
         a.action_type,
         a.field_name,
         COALESCE(a.access_reason, '') AS access_reason,
         a.created_at::text AS created_at,
         s.id::text AS entity_id,
         s.full_name AS entity_name,
         COALESCE(aa.mobile, '') AS actor_mobile,
         COALESCE(ap.display_name, '') AS actor_name
       FROM student_sensitive_access_audit a
       JOIN students s ON s.id = a.student_id
       LEFT JOIN auth_accounts aa ON aa.id = a.actor_account_id
       LEFT JOIN auth_profiles ap ON ap.id = a.actor_profile_id
       ${whereStudentsSql}
       UNION ALL
       SELECT
         a2.id::text AS audit_id,
         'STAFF'::text AS module_name,
         'READ'::text AS action_type,
         COALESCE(a2.field_name, '') AS field_name,
         COALESCE(a2.reason, '') AS access_reason,
         a2.created_at::text AS created_at,
         st.id::text AS entity_id,
         st.full_name AS entity_name,
         COALESCE(aa2.mobile, '') AS actor_mobile,
         COALESCE(ap2.display_name, '') AS actor_name
       FROM staff_audit_logs a2
       JOIN staff st ON st.id = a2.staff_id
       LEFT JOIN auth_accounts aa2 ON aa2.id = a2.actor_account_id
       LEFT JOIN auth_profiles ap2 ON ap2.id = a2.actor_profile_id
       ${whereStaffSql}
         AND a2.event_code = 'SENSITIVE_READ'
     ) audit
     ORDER BY audit.created_at DESC
     LIMIT $${listParams.length - 1}
     OFFSET $${listParams.length}`,
    listParams
  );

  return {
    ok: true,
    canManage: hasAnyPermission(resolved.access.permissions, ['access_control.manage']),
    page,
    pageSize,
    total,
    totalPages,
    rows: (listRes.rows as Array<Record<string, unknown>>).map((row) => ({
      auditId: String(row.audit_id || ''),
      module: String(row.module_name || 'STUDENTS'),
      actionType: String(row.action_type || ''),
      fieldName: String(row.field_name || ''),
      accessReason: String(row.access_reason || ''),
      createdAt: String(row.created_at || ''),
      entityId: String(row.entity_id || ''),
      entityName: String(row.entity_name || ''),
      actorMobile: String(row.actor_mobile || ''),
      actorName: String(row.actor_name || '')
    }))
  };
}

export async function listAccessControlAudit(input: {
  token: string;
  institutionId?: string;
  page?: number;
  pageSize?: number;
  eventCode?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token) });
  if (!resolved.ok) return resolved;
  if (!canViewAudit(resolved.access)) return { ok: false, error: 'Not allowed to view audit logs' };

  const institutionId = resolveInstitutionId(resolved.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(5, Math.min(200, Number(input.pageSize || 20)));
  const params: unknown[] = [institutionId];
  const where: string[] = [
    'a.tenant_institution_id=$1::uuid',
    `COALESCE(a.module_code, '') = 'ACCESS_CONTROL'`
  ];
  if(!resolved.access.isCompanyRole&&!['CHAIRMAN_FOUNDER','SUPER_ADMIN'].includes(resolved.access.roleCode)){
    params.push(resolved.access.allowedCampusIds);
    where.push('ap.institution_id=$1 AND ap.campus_id=ANY($2::uuid[])');
  }

  const eventCode = cleanText(input.eventCode).toUpperCase();
  if (eventCode) {
    params.push(eventCode);
    where.push(`UPPER(COALESCE(a.event_code, '')) LIKE $${params.length}`);
  }

  const search = cleanText(input.search).toLowerCase();
  if (search) {
    params.push(`%${search}%`);
    where.push(`(
      LOWER(COALESCE(a.event_code, '')) LIKE $${params.length}
      OR LOWER(COALESCE(a.event_status, '')) LIKE $${params.length}
      OR LOWER(COALESCE(ap.display_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(aa.mobile, '')) LIKE $${params.length}
      OR LOWER(COALESCE(i.name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(a.payload_json::text, '')) LIKE $${params.length}
    )`);
  }

  const dateFrom = cleanText(input.dateFrom);
  if (dateFrom) {
    params.push(dateFrom);
    where.push(`a.created_at::date >= $${params.length}::date`);
  }

  const dateTo = cleanText(input.dateTo);
  if (dateTo) {
    params.push(dateTo);
    where.push(`a.created_at::date <= $${params.length}::date`);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM audit_logs a
     LEFT JOIN auth_accounts aa ON aa.id = a.actor_account_id
     LEFT JOIN auth_profiles ap ON ap.id = a.actor_profile_id
     JOIN institutions i ON i.id=a.tenant_institution_id
     ${whereSql}`,
    params
  );
  const total = Number((countRes.rows[0] as { total?: number } | undefined)?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;

  const listParams = [...params, pageSize, offset];
  const listRes = await db.query(
    `SELECT
       a.id::text AS audit_id,
       a.event_code,
       a.event_status,
       a.created_at::text AS created_at,
       COALESCE(aa.mobile, '') AS actor_mobile,
       COALESCE(ap.display_name, '') AS actor_name,
       COALESCE(i.id::text, '') AS institution_id,
       COALESCE(i.name, '') AS institution_name,
       COALESCE(a.payload_json, '{}'::jsonb) AS payload_json
     FROM audit_logs a
     LEFT JOIN auth_accounts aa ON aa.id = a.actor_account_id
     LEFT JOIN auth_profiles ap ON ap.id = a.actor_profile_id
     JOIN institutions i ON i.id=a.tenant_institution_id
     ${whereSql}
     ORDER BY a.created_at DESC
     LIMIT $${listParams.length - 1}
     OFFSET $${listParams.length}`,
    listParams
  );

  return {
    ok: true,
    canManage: hasAnyPermission(resolved.access.permissions, ['access_control.manage']),
    page,
    pageSize,
    total,
    totalPages,
    rows: (listRes.rows as Array<Record<string, unknown>>).map((row) => ({
      auditId: String(row.audit_id || ''),
      eventCode: String(row.event_code || ''),
      eventStatus: String(row.event_status || ''),
      createdAt: String(row.created_at || ''),
      actorName: String(row.actor_name || ''),
      actorMobile: String(row.actor_mobile || ''),
      institutionId: String(row.institution_id || ''),
      institutionName: String(row.institution_name || ''),
      payload: row.payload_json || {}
    }))
  };
}

export async function listAuditInstitutions(input: {
  token: string;
}): Promise<
  | {
      ok: true;
      institutions: Array<{ id: string; name: string }>;
      defaultInstitutionId: string;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token)
  });
  if (!resolved.ok) return resolved;
  if (!canViewAudit(resolved.access)) return { ok: false, error: 'Not allowed to view audit logs' };

  if (resolved.access.isCompanyRole) {
    const out = await db.query(
      `SELECT id::text AS id, name
       FROM institutions
       WHERE is_active = TRUE
       ORDER BY LOWER(name) ASC
       LIMIT 500`
    );
    const institutions = (out.rows as Array<{ id?: string; name?: string }>).map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || '')
    }));
    return {
      ok: true,
      institutions,
      defaultInstitutionId: institutions[0]?.id || ''
    };
  }

  const institutionId = cleanText(resolved.access.tenantId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  const out = await db.query(
    `SELECT id::text AS id, name
     FROM institutions
     WHERE id = $1::uuid
     LIMIT 1`,
    [institutionId]
  );
  const row = (out.rows[0] as { id?: string; name?: string } | undefined) || null;
  if (!row?.id) return { ok: true, institutions: [], defaultInstitutionId: '' };
  return {
    ok: true,
    institutions: [{ id: String(row.id), name: String(row.name || '') }],
    defaultInstitutionId: String(row.id)
  };
}

export async function security_auditServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'security-audit-service' };
}
