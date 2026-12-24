import { linkedStudentIdsForProfile } from '../repositories/timetable.js';
import { requestedScope } from './tenant-access-service.js';
import { db } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';
import { sendCommunicationMessage } from './notifications-service.js';

type CircularStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type CircularType = 'INFORMATION' | 'ACKNOWLEDGEMENT' | 'CONSENT' | 'POLL' | 'REGISTRATION';
type PriorityLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
type ResponseMode = 'NONE' | 'ACKNOWLEDGE' | 'YES_NO' | 'SINGLE_SELECT' | 'MULTI_SELECT' | 'FREE_TEXT' | 'QUANTITY' | 'CONSENT';

const VIEW_ANY = ['circular.view', 'circular.manage'];
const MANAGE_ANY = ['circular.manage'];
const ANALYTICS_ANY = ['circular.manage'];
const ACK_ANY = ['circular.view', 'circular.manage'];
const RESPONSE_ANY = ['circular.view', 'circular.manage'];
const REMIND_ANY = ['circular.manage'];

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizePage(value: unknown): number {
  const n = Number(value || 1);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.trunc(n));
}

function normalizePageSize(value: unknown): number {
  const n = Number(value || 20);
  if (!Number.isFinite(n)) return 20;
  return Math.max(5, Math.min(200, Math.trunc(n)));
}

function normalizeDate(value: unknown): string {
  const raw = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
}

function normalizeRoleCode(value: unknown): string {
  return cleanText(value).toUpperCase();
}

function normalizeStatus(value: unknown): CircularStatus | '' {
  const raw = cleanText(value).toUpperCase();
  if (raw === 'DRAFT' || raw === 'PUBLISHED' || raw === 'ARCHIVED') return raw;
  return '';
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canAnalytics(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, ANALYTICS_ANY);
}

function canAcknowledge(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, ACK_ANY);
}

function canResponse(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, RESPONSE_ANY) || canView(access);
}

function canRemind(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, REMIND_ANY);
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
  const own = cleanText(access.tenantId);
  if (!own) return { ok: false, error: 'Institution context is required' };
  if (requested && requested !== own) return { ok: false, error: 'Not authorized for institution' };
  return { ok: true, institutionId: own };
}

function wholeSchool(actor:TenantAccessProfile){
  return actor.isCompanyRole||actor.roleCodes.some(r=>['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(r));
}

async function permitsCircular(actor:TenantAccessProfile,school:string,id:string,mode:'manage'|'detail'|'respond',student=''){
  const manager=mode!=='respond'&&canManage(actor);
  const wards=!manager&&!student?await linkedStudentIdsForProfile(school,actor):[student];
  const result=await db.query(`SELECT FROM circulars c WHERE c.institution_id=$1 AND c.id=$2
    AND NOT c.soft_deleted AND c.is_active AND c.circular_code NOT LIKE 'NTC-%'
    AND (c.campus_id=ANY($3::uuid[]) OR (c.campus_id IS NULL AND $4))
    AND ($5 OR (c.status='PUBLISHED' AND EXISTS (
      SELECT FROM circular_audience a WHERE a.circular_id=c.id AND a.is_active
        AND (a.campus_id IS NULL OR a.campus_id=c.campus_id)
        AND (a.audience_type='ALL' OR (a.audience_type='ROLE' AND a.role_code=$6)
          OR (a.audience_type='PROFILE' AND a.profile_id=$7)
          OR (a.audience_type='WARD' AND a.profile_id::text=ANY($8::text[]))))))`,
    [school,id,actor.allowedCampusIds,mode!=='manage'||wholeSchool(actor),manager,actor.roleCode,actor.profileId,wards]);
  return !!result.rowCount;
}

function resolveCampusScope(
  access: TenantAccessProfile,
  requestedCampusId?: string
): { ok: true; campusId: string } | { ok: false; error: string } {
  const requested = cleanText(requestedCampusId);
  const allowedCampusIds = Array.isArray(access.allowedCampusIds)
    ? access.allowedCampusIds.map((x) => cleanText(x)).filter(Boolean)
    : [];
  if(requested&&!allowedCampusIds.includes(requested))return {ok:false,error:'Not authorized for campus'};
  if(!requested&&!wholeSchool(access)&&allowedCampusIds.length===1)return {ok:true,campusId:allowedCampusIds[0]};
  return {ok:true,campusId:requested};
}


async function addAuditLog(input: {
  institutionId: string;
  circularId?: string;
  action: string;
  actorProfileId?: string;
  actorRoleCode?: string;
  metaJson?: Record<string, unknown>;
}): Promise<void> {
  await db.query(
    `INSERT INTO circular_audit_logs
      (institution_id, circular_id, action, actor_profile_id, actor_role_code, meta_json, created_at)
     VALUES ($1::uuid, NULLIF($2,'')::uuid, $3, NULLIF($4,'')::uuid, NULLIF($5,''), $6::jsonb, NOW())`,
    [
      cleanText(input.institutionId),
      cleanText(input.circularId),
      cleanText(input.action),
      cleanText(input.actorProfileId),
      cleanText(input.actorRoleCode),
      JSON.stringify(input.metaJson || {})
    ]
  );
}

export async function listCircularLookups(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      canManage: boolean;
      canAnalytics: boolean;
      canAcknowledge: boolean;
      canResponse: boolean;
      canRemind: boolean;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      roles: Array<{ roleCode: string; roleName: string }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const campusScoped = resolveCampusScope(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;

  const allowedCampusIds = (resolved.access.allowedCampusIds || []).map((x) => cleanText(x)).filter(Boolean);
  const [institutionsRes, campusesRes, rolesRes] = await Promise.all([
    resolved.access.isCompanyRole
      ? db.query(`SELECT id::text AS id, name FROM institutions WHERE is_active = TRUE ORDER BY name ASC`)
      : db.query(`SELECT id::text AS id, name FROM institutions WHERE id = $1::uuid AND is_active = TRUE`, [scoped.institutionId]),
    db.query(
      `SELECT id::text AS id, name
       FROM campuses
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
         AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))
       ORDER BY name ASC`,
      [scoped.institutionId, allowedCampusIds]
    ),
    db.query(
      `SELECT role_code, role_name
       FROM roles
       WHERE is_active = TRUE
       ORDER BY role_name ASC`
    )
  ]);

  return {
    ok: true,
    institutionId: scoped.institutionId,
    canManage: canManage(resolved.access),
    canAnalytics: canAnalytics(resolved.access),
    canAcknowledge: canAcknowledge(resolved.access),
    canResponse: canResponse(resolved.access),
    canRemind: canRemind(resolved.access),
    institutions: (institutionsRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({ id: cleanText(x.id), name: cleanText(x.name) })),
    campuses: (campusesRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({ id: cleanText(x.id), name: cleanText(x.name) })),
    roles: (rolesRes.rows as Array<{ role_code?: string; role_name?: string }>).map((x) => ({
      roleCode: cleanText(x.role_code),
      roleName: cleanText(x.role_name) || cleanText(x.role_code)
    }))
  };
}

export async function listCirculars(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  studentId?: string;
  status?: string;
  circularType?: string;
  search?: string;
  forMe?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      canAnalytics: boolean;
      canAcknowledge: boolean;
      canResponse: boolean;
      canRemind: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  const activeRoleCode = normalizeRoleCode(resolved.access.roleCode);
  const isParentOrStudent = activeRoleCode === 'PARENT' || activeRoleCode === 'STUDENT';
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const campusScoped = resolveCampusScope(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;
  const status = normalizeStatus(input.status);
  const circularType = cleanText(input.circularType).toUpperCase();
  const search = cleanText(input.search);
  let wardStudentIds: string[] = [];
  let selectedStudentId = '';
  if (isParentOrStudent) {
    wardStudentIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
    const requestedStudentId = cleanText(input.studentId);
    if (requestedStudentId) {
      if (!wardStudentIds.includes(requestedStudentId)) return { ok: false, error: 'Not authorized for selected ward' };
      selectedStudentId = requestedStudentId;
    } else if (wardStudentIds.length === 1) {
      selectedStudentId = wardStudentIds[0];
    }
  }

  const where: string[] = [
    'c.institution_id = $1::uuid',
    'c.soft_deleted = FALSE',
    'c.is_active = TRUE'
  ];
  const params: Array<string | number | string[] | null> = [scoped.institutionId];
  let idx = 2;

  where.push("c.circular_code NOT LIKE 'NTC-%'",`(c.campus_id IS NULL OR c.campus_id=ANY($${idx++}::uuid[]))`);
  params.push(resolved.access.allowedCampusIds);
  if (!canManage(resolved.access)) {
    where.push("c.status = 'PUBLISHED'");
  } else if (status) {
    where.push(`c.status = $${idx++}`);
    params.push(status);
  }

  if (campusScoped.campusId) {
    where.push(`(c.campus_id IS NULL OR c.campus_id = $${idx++}::uuid)`);
    params.push(campusScoped.campusId);
  }

  if (circularType) {
    where.push(`c.circular_type = $${idx++}`);
    params.push(circularType);
  }

  if (search) {
    where.push(`(c.title ILIKE $${idx} OR c.content_text ILIKE $${idx})`);
    params.push(`%${search}%`);
    idx += 1;
  }

  if(input.forMe||!canManage(resolved.access)){
    where.push(`EXISTS (SELECT FROM circular_audience ca WHERE ca.circular_id=c.id AND ca.is_active
      AND (ca.campus_id IS NULL OR ca.campus_id=c.campus_id)
      AND (ca.audience_type='ALL' OR (ca.audience_type='ROLE' AND ca.role_code=$${idx})
        OR (ca.audience_type='PROFILE' AND ca.profile_id=$${idx+1})
        OR (ca.audience_type='WARD' AND ca.profile_id::text=ANY($${idx+2}::text[]))))`);
    params.push(activeRoleCode,resolved.access.profileId,selectedStudentId?[selectedStudentId]:wardStudentIds);
    idx+=3;
  }

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM circulars c
     WHERE ${where.join(' AND ')}`,
    params
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const rowsRes = await db.query(
    `SELECT
       c.id::text AS circular_id,
       (SELECT json_build_object('id',x.plan_id,'year',x.year_id) FROM fee_special_collections x
         WHERE x.circular_id=c.id AND x.institution_id=c.institution_id AND x.campus_id=c.campus_id) AS collection,
       c.circular_code,
       c.title,
       c.content_text,
       c.circular_type,
       c.priority_level,
       c.response_mode,
       c.requires_acknowledgement,
       c.requires_response,
       c.status,
       c.institution_id::text AS institution_id,
       c.campus_id::text AS campus_id,
       cp.name AS campus_name,
       COALESCE(up.display_name, '-') AS created_by_name,
       c.created_at,
       c.updated_at,
       c.due_at,
       EXISTS(
         SELECT 1 FROM circular_acknowledgements ca
         WHERE ca.circular_id = c.id
           AND ca.profile_id = $${idx}::uuid
       ) AS acked_by_me,
       EXISTS(
         SELECT 1 FROM circular_responses cr
         WHERE cr.circular_id = c.id
           AND cr.profile_id = $${idx}::uuid
           AND cr.student_id IS NOT DISTINCT FROM $${idx + 1}::uuid
       ) AS responded_by_me,
       (
         SELECT
           CASE
             WHEN cr.response_mode = 'YES_NO' THEN CASE WHEN cr.yes_no_value IS TRUE THEN 'Yes' ELSE 'No' END
             WHEN cr.response_mode = 'CONSENT' THEN CASE WHEN cr.consent_value IS TRUE THEN 'Consent Given' ELSE 'Consent Declined' END
             WHEN cr.response_mode = 'FREE_TEXT' THEN COALESCE(NULLIF(cr.free_text_value, ''), 'Submitted')
             WHEN cr.response_mode = 'QUANTITY' THEN COALESCE(cr.quantity_value::text, 'Submitted')
             WHEN cr.response_mode = 'SINGLE_SELECT' THEN COALESCE(cro.option_label, cro.option_code, 'Submitted')
             WHEN cr.response_mode = 'MULTI_SELECT' THEN COALESCE((
               SELECT STRING_AGG(COALESCE(cro2.option_label, cro2.option_code), ', ' ORDER BY COALESCE(cro2.sort_order, 0), COALESCE(cro2.option_label, cro2.option_code))
               FROM circular_multi_select_responses cmsr
               JOIN circular_response_options cro2 ON cro2.id = cmsr.option_id AND cro2.circular_id=cr.circular_id
               WHERE cmsr.circular_response_id = cr.id
             ), 'Submitted')
             ELSE 'Submitted'
           END
         FROM circular_responses cr
         LEFT JOIN circular_response_options cro ON cro.id = cr.selected_option_id AND cro.circular_id=cr.circular_id
         WHERE cr.circular_id = c.id
           AND cr.profile_id = $${idx}::uuid
           AND cr.student_id IS NOT DISTINCT FROM $${idx + 1}::uuid
         LIMIT 1
       ) AS my_response_display,
       (
         SELECT COALESCE(
           json_agg(
             json_build_object(
               'optionId', crox.id::text,
               'optionCode', crox.option_code,
               'optionLabel', COALESCE(crox.option_label, crox.option_code),
               'sortOrder', COALESCE(crox.sort_order, 0)
             )
             ORDER BY COALESCE(crox.sort_order, 0), COALESCE(crox.option_label, crox.option_code)
           ),
           '[]'::json
         )
         FROM circular_response_options crox
         WHERE crox.circular_id = c.id
           AND crox.is_active = TRUE
       ) AS response_options,
       (SELECT COUNT(*)::int FROM circular_responses crx WHERE crx.circular_id = c.id) AS response_count,
       CASE
         WHEN c.response_mode = 'YES_NO' THEN (
           SELECT CONCAT(
             'Yes ',
             COUNT(*) FILTER (WHERE cry.yes_no_value IS TRUE)::int,
             ' • No ',
             COUNT(*) FILTER (WHERE cry.yes_no_value IS FALSE)::int
           )
           FROM circular_responses cry
           WHERE cry.circular_id = c.id
         )
         WHEN c.response_mode = 'CONSENT' THEN (
           SELECT CONCAT(
             'Consent ',
             COUNT(*) FILTER (WHERE crc.consent_value IS TRUE)::int,
             ' • Declined ',
             COUNT(*) FILTER (WHERE crc.consent_value IS FALSE)::int
           )
           FROM circular_responses crc
           WHERE crc.circular_id = c.id
         )
         WHEN c.response_mode = 'SINGLE_SELECT' THEN (
           SELECT STRING_AGG(CONCAT(s.option_label, ' ', s.cnt), ' • ' ORDER BY s.cnt DESC, s.option_label)
           FROM (
             SELECT
               COALESCE(cro.option_label, cro.option_code, 'Submitted') AS option_label,
               COUNT(*)::int AS cnt
             FROM circular_responses crs
             LEFT JOIN circular_response_options cro ON cro.id = crs.selected_option_id AND cro.circular_id=crs.circular_id
             WHERE crs.circular_id = c.id
             GROUP BY COALESCE(cro.option_label, cro.option_code, 'Submitted')
           ) s
         )
         WHEN c.response_mode = 'MULTI_SELECT' THEN (
           SELECT STRING_AGG(CONCAT(s.option_label, ' ', s.cnt), ' • ' ORDER BY s.cnt DESC, s.option_label)
           FROM (
             SELECT
               COALESCE(cro.option_label, cro.option_code, 'Submitted') AS option_label,
               COUNT(*)::int AS cnt
             FROM circular_multi_select_responses cmsr
             JOIN circular_responses crm ON crm.id = cmsr.circular_response_id
             LEFT JOIN circular_response_options cro ON cro.id = cmsr.option_id AND cro.circular_id=crm.circular_id
             WHERE crm.circular_id = c.id
             GROUP BY COALESCE(cro.option_label, cro.option_code, 'Submitted')
           ) s
         )
         WHEN c.response_mode = 'FREE_TEXT' THEN (
           SELECT CONCAT(COUNT(*)::int, ' text response(s)')
           FROM circular_responses crf
           WHERE crf.circular_id = c.id
         )
         WHEN c.response_mode = 'QUANTITY' THEN (
           SELECT CONCAT(COUNT(*)::int, ' quantity response(s)')
           FROM circular_responses crq
           WHERE crq.circular_id = c.id
         )
         ELSE NULL
       END AS response_summary,
       CASE
         WHEN c.due_at IS NULL THEN 'NOT_DUE'
         WHEN c.due_at > NOW() THEN 'PENDING'
         ELSE 'OVERDUE'
       END AS due_status,
       (SELECT COUNT(*)::int FROM circular_audience a WHERE a.circular_id = c.id AND a.is_active = TRUE) AS audience_count
     FROM circulars c
     LEFT JOIN campuses cp ON cp.id = c.campus_id
     LEFT JOIN auth_profiles up ON up.id = c.created_by
     WHERE ${where.join(' AND ')}
     ORDER BY COALESCE(c.due_at, c.created_at) DESC, c.created_at DESC, c.id DESC
     LIMIT $${idx + 2}
     OFFSET $${idx + 3}`,
    params.concat([cleanText(resolved.access.profileId), selectedStudentId || null, pageSize, offset])
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    canAnalytics: canAnalytics(resolved.access),
    canAcknowledge: canAcknowledge(resolved.access),
    canResponse: canResponse(resolved.access),
    canRemind: canRemind(resolved.access),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: (rowsRes.rows as Array<any>).map((row) => ({
      circularId: cleanText(row.circular_id),
      collection: row.collection,
      circularCode: cleanText(row.circular_code),
      title: cleanText(row.title),
      contentText: cleanText(row.content_text),
      circularType: cleanText(row.circular_type),
      priorityLevel: cleanText(row.priority_level),
      responseMode: cleanText(row.response_mode),
      requiresAcknowledgement: Boolean(row.requires_acknowledgement),
      requiresResponse: Boolean(row.requires_response),
      status: cleanText(row.status),
      institutionId: cleanText(row.institution_id),
      campusId: cleanText(row.campus_id),
      campusName: cleanText(row.campus_name),
      createdByName: cleanText(row.created_by_name),
      dueAt: row.due_at || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      ackedByMe: Boolean(row.acked_by_me),
      respondedByMe: Boolean(row.responded_by_me),
      myResponseDisplay: cleanText(row.my_response_display),
      responseOptions: Array.isArray(row.response_options) ? row.response_options : [],
      responseCount: Number(row.response_count || 0),
      responseSummary: cleanText(row.response_summary),
      dueStatus: cleanText(row.due_status),
      audienceCount: Number(row.audience_count || 0)
    }))
  };
}

export async function upsertCircular(input: {
  token: string;
  circularId?: string;
  institutionId?: string;
  campusId?: string;
  title: string;
  contentText?: string;
  circularType?: string;
  priorityLevel?: string;
  responseMode?: string;
  dueAt?: string;
  requiresAcknowledgement?: boolean;
  requiresResponse?: boolean;
  responseOptions?: Array<{
    optionCode?: string;
    optionLabel: string;
    sortOrder?: number;
    isActive?: boolean;
  }>;
  targetRoles?: string[];
  targetProfileIds?: string[];
  status?: string;
}): Promise<{ ok: true; circularId: string; status: CircularStatus } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const campusScoped = resolveCampusScope(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;

  const circularId = cleanText(input.circularId);
  const title = cleanText(input.title);
  const contentText = cleanText(input.contentText);
  if (title.length < 3) return { ok: false, error: 'Title is required' };
  const circularType = (cleanText(input.circularType).toUpperCase() || 'INFORMATION') as CircularType;
  const priorityLevel = (cleanText(input.priorityLevel).toUpperCase() || 'NORMAL') as PriorityLevel;
  const responseMode = (cleanText(input.responseMode).toUpperCase() || 'NONE') as ResponseMode;
  const status = (normalizeStatus(input.status) || 'DRAFT') as CircularStatus;
  const dueAt = cleanText(input.dueAt);
  const targetRoles = (Array.isArray(input.targetRoles) ? input.targetRoles : [])
    .map((x) => normalizeRoleCode(x))
    .filter(Boolean);
  const targetProfileIds = (Array.isArray(input.targetProfileIds) ? input.targetProfileIds : [])
    .map((x) => cleanText(x))
    .filter(Boolean);
  if(!campusScoped.campusId&&!wholeSchool(resolved.access))return {ok:false,error:'Not authorized for school-wide circulars'};
  if(circularId&&!await permitsCircular(resolved.access,scoped.institutionId,circularId,'manage'))
    return {ok:false,error:'Circular not found'};
  if(targetProfileIds.length){
    const profiles=await db.query(`SELECT id FROM auth_profiles WHERE institution_id=$1 AND is_active
      AND id=ANY($2::uuid[]) AND ($3::uuid IS NULL OR campus_id=$3)`,[scoped.institutionId,targetProfileIds,campusScoped.campusId||null]);
    if(profiles.rowCount!==new Set(targetProfileIds).size)return {ok:false,error:'Not authorized for audience'};
  }
  const responseOptions = (Array.isArray(input.responseOptions) ? input.responseOptions : [])
    .map((x, idx) => ({
      optionCode: cleanText(x.optionCode) || `OPT_${String(idx + 1).padStart(2, '0')}`,
      optionLabel: cleanText(x.optionLabel),
      sortOrder: Number.isFinite(Number(x.sortOrder)) ? Number(x.sortOrder) : idx + 1,
      isActive: x.isActive !== false
    }))
    .filter((x) => x.optionLabel.length > 0);

  if (!circularId) {
    const codeSeedRes = await db.query(
      `SELECT COUNT(*)::int AS total
       FROM circulars
       WHERE institution_id = $1::uuid
         AND soft_deleted = FALSE`,
      [scoped.institutionId]
    );
    const code = `CIR-${String(Number(codeSeedRes.rows[0]?.total || 0) + 1).padStart(5, '0')}`;
    const insertRes = await db.query(
      `INSERT INTO circulars
        (institution_id, campus_id, circular_code, title, content_text, circular_type, priority_level, response_mode, due_at, requires_acknowledgement, requires_response, status, created_by, updated_by, created_at, updated_at)
       VALUES ($1::uuid, NULLIF($2,'')::uuid, $3, $4, $5, $6, $7, $8, NULLIF($9,'')::timestamptz, $10, $11, $12, NULLIF($13,'')::uuid, NULLIF($13,'')::uuid, NOW(), NOW())
       RETURNING id::text`,
      [
        scoped.institutionId,
        campusScoped.campusId,
        code,
        title,
        contentText,
        circularType,
        priorityLevel,
        responseMode,
        dueAt,
        Boolean(input.requiresAcknowledgement),
        Boolean(input.requiresResponse),
        status,
        cleanText(resolved.access.profileId)
      ]
    );
    const newId = cleanText(insertRes.rows[0]?.id);
    await replaceAudience({ circularId: newId, targetRoles, targetProfileIds, institutionId: scoped.institutionId, campusId: campusScoped.campusId });
    await replaceResponseOptions({ circularId: newId, responseMode, options: responseOptions });
    await addAuditLog({
      institutionId: scoped.institutionId,
      circularId: newId,
      action: 'CREATE',
      actorProfileId: cleanText(resolved.access.profileId),
      actorRoleCode: normalizeRoleCode(resolved.access.roleCode),
      metaJson: { status, circularType, responseMode }
    });
    return { ok: true, circularId: newId, status };
  }

  const existingRes = await db.query(
    `SELECT id::text AS id
     FROM circulars
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND NOT EXISTS(SELECT FROM fee_special_collections WHERE circular_id=$1 AND institution_id=$2)
       AND soft_deleted = FALSE`,
    [circularId, scoped.institutionId]
  );
  if (!existingRes.rowCount) return { ok: false, error: 'Circular not found' };

  const changed = await db.query(
    `UPDATE circulars
     SET campus_id = NULLIF($2,'')::uuid,
         title = $3,
         content_text = $4,
         circular_type = $5,
         priority_level = $6,
         response_mode = $7,
         due_at = NULLIF($8,'')::timestamptz,
         requires_acknowledgement = $9,
         requires_response = $10,
         status = $11,
         updated_by = NULLIF($12,'')::uuid,
         updated_at = NOW()
     WHERE id = $1::uuid AND institution_id=$13 AND NOT soft_deleted AND is_active
       AND circular_code NOT LIKE 'NTC-%'
       AND ((campus_id IS NULL AND $14) OR campus_id=ANY($15::uuid[]))`,
    [
      circularId,
      campusScoped.campusId,
      title,
      contentText,
      circularType,
      priorityLevel,
      responseMode,
      dueAt,
      Boolean(input.requiresAcknowledgement),
      Boolean(input.requiresResponse),
      status,
      cleanText(resolved.access.profileId), scoped.institutionId, wholeSchool(resolved.access), resolved.access.allowedCampusIds
    ]
  );
  if (!changed.rowCount) return { ok:false, error:'Circular not found' };
  await replaceAudience({ circularId, targetRoles, targetProfileIds, institutionId: scoped.institutionId, campusId: campusScoped.campusId });
  await replaceResponseOptions({ circularId, responseMode, options: responseOptions });
  await addAuditLog({
    institutionId: scoped.institutionId,
    circularId,
    action: 'UPDATE',
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode),
    metaJson: { status, circularType, responseMode }
  });
  return { ok: true, circularId, status };
}

async function replaceResponseOptions(input: {
  circularId: string;
  responseMode: ResponseMode;
  options: Array<{ optionCode: string; optionLabel: string; sortOrder: number; isActive: boolean }>;
}): Promise<void> {
  await db.query(`DELETE FROM circular_response_options WHERE circular_id = $1::uuid`, [input.circularId]);
  if (input.responseMode !== 'SINGLE_SELECT' && input.responseMode !== 'MULTI_SELECT') return;
  for (const opt of input.options) {
    await db.query(
      `INSERT INTO circular_response_options
        (circular_id, option_code, option_label, sort_order, is_active, created_at)
       VALUES ($1::uuid, $2, $3, $4, $5, NOW())`,
      [input.circularId, cleanText(opt.optionCode), cleanText(opt.optionLabel), Number(opt.sortOrder || 0), Boolean(opt.isActive)]
    );
  }
}

async function replaceAudience(input: {
  circularId: string;
  targetRoles: string[];
  targetProfileIds: string[];
  institutionId: string;
  campusId?: string;
}): Promise<void> {
  await db.query(`DELETE FROM circular_audience WHERE circular_id = $1::uuid`, [input.circularId]);
  if (!input.targetRoles.length && !input.targetProfileIds.length) {
    await db.query(
      `INSERT INTO circular_audience
        (circular_id, audience_type, campus_id, is_active, created_at)
       VALUES ($1::uuid, 'ALL', NULLIF($2,'')::uuid, TRUE, NOW())`,
      [input.circularId, cleanText(input.campusId)]
    );
    return;
  }
  for (const roleCode of input.targetRoles) {
    await db.query(
      `INSERT INTO circular_audience
        (circular_id, audience_type, role_code, campus_id, is_active, created_at)
       VALUES ($1::uuid, 'ROLE', $2, NULLIF($3,'')::uuid, TRUE, NOW())`,
      [input.circularId, roleCode, cleanText(input.campusId)]
    );
  }
  for (const profileId of input.targetProfileIds) {
    await db.query(
      `INSERT INTO circular_audience
        (circular_id, audience_type, profile_id, campus_id, is_active, created_at)
       VALUES ($1::uuid, 'PROFILE', $2::uuid, NULLIF($3,'')::uuid, TRUE, NOW())`,
      [input.circularId, profileId, cleanText(input.campusId)]
    );
  }
}

async function circularRecipients(school:string, id:string, actor:TenantAccessProfile, pending:boolean, targets?:string[]) {
  const result:{rows:{id:string;campus_id:string|null}[]}=await db.query(`
    SELECT p.id,c.campus_id FROM circulars c
    JOIN auth_profiles p ON p.institution_id=c.institution_id AND p.is_active
      AND (c.campus_id IS NULL OR p.campus_id=c.campus_id)
    WHERE c.institution_id=$1 AND c.id=$2 AND c.is_active AND NOT c.soft_deleted
      AND c.status='PUBLISHED' AND c.circular_code NOT LIKE 'NTC-%'
      AND ((c.campus_id IS NULL AND $3) OR c.campus_id=ANY($4::uuid[]))
      AND ($5::uuid[] IS NULL OR p.id=ANY($5))
      AND EXISTS (SELECT FROM circular_audience a WHERE a.circular_id=c.id AND a.is_active
        AND (a.campus_id IS NULL OR a.campus_id=p.campus_id)
        AND (a.audience_type='ALL' OR (a.audience_type='PROFILE' AND a.profile_id=p.id)
          OR (a.audience_type='ROLE' AND EXISTS (
            SELECT FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id
            WHERE pr.profile_id=p.id AND pr.is_active AND r.is_active AND r.role_code=a.role_code))))
      AND (NOT $6 OR (
        NOT EXISTS (SELECT FROM circular_acknowledgements WHERE circular_id=c.id AND profile_id=p.id)
        AND NOT EXISTS (SELECT FROM circular_responses WHERE circular_id=c.id AND profile_id=p.id)))`,
    [school,id,wholeSchool(actor),actor.allowedCampusIds,targets??null,pending]);
  return {campusId:result.rows[0]?.campus_id??undefined,targetProfileIds:result.rows.map(p=>p.id)};
}

export async function publishCircular(input: {
  token: string;
  institutionId?: string;
  circularId: string;
}): Promise<{ ok: true; circularId: string; status: string; notification?: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to publish circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);
  if (!circularId) return { ok: false, error: 'circularId is required' };

  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'manage'))
    return {ok:false,error:'Circular not found'};
  const rowRes = await db.query(
    `SELECT id::text AS circular_id, title, content_text, status
     FROM circulars
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND soft_deleted = FALSE`,
    [circularId, scoped.institutionId]
  );
  if (!rowRes.rowCount) return { ok: false, error: 'Circular not found' };
  const row = rowRes.rows[0] as { circular_id?: string; title?: string; content_text?: string; status?: string };
  if (cleanText(row.status) === 'PUBLISHED') {
    return { ok: true, circularId, status: 'PUBLISHED' };
  }

  const published = await db.query(
    `UPDATE circulars
     SET status = 'PUBLISHED',
         updated_by = NULLIF($2,'')::uuid,
         updated_at = NOW()
     WHERE id = $1::uuid AND institution_id=$3 AND NOT soft_deleted AND is_active
       AND circular_code NOT LIKE 'NTC-%'
       AND ((campus_id IS NULL AND $4) OR campus_id=ANY($5::uuid[]))
     RETURNING title,content_text`,
    [circularId, cleanText(resolved.access.profileId),scoped.institutionId,wholeSchool(resolved.access),resolved.access.allowedCampusIds]
  );
  if (!published.rowCount) return {ok:false,error:'Circular not found'};

  await addAuditLog({
    institutionId: scoped.institutionId,
    circularId,
    action: 'PUBLISH',
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
  });

  const recipients=await circularRecipients(scoped.institutionId,circularId,resolved.access,false);
  if (!recipients.targetProfileIds.length) return {ok:true,circularId,status:'PUBLISHED',notification:'No matching recipients'};
  const notify = await sendCommunicationMessage({
    ...recipients,
    token: cleanText(input.token),
    title: `Circular: ${cleanText(published.rows[0].title)}`,
    body: cleanText(published.rows[0].content_text).slice(0, 4000),
    threadType: 'CIRCULAR',
    messageType: 'CIRCULAR',
    priority: 'NORMAL',
    notificationCode: 'CIRCULAR_PUBLISHED'
  }, 'publication', scoped.institutionId);

  return {
    ok: true,
    circularId,
    status: 'PUBLISHED',
    notification: notify.ok ? `Notified ${notify.recipientCount} recipient(s)` : `Publish done. Notification skipped: ${notify.error}`
  };
}

export async function getCircularDetail(input: {
  token: string;
  institutionId?: string;
  studentId?: string;
  circularId: string;
}): Promise<{ ok: true; row: Record<string, unknown> } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);
  const activeRoleCode = normalizeRoleCode(resolved.access.roleCode);
  const isParentOrStudent = activeRoleCode === 'PARENT' || activeRoleCode === 'STUDENT';
  let selectedStudentId = '';
  if (isParentOrStudent) {
    const wardStudentIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
    const requestedStudentId = cleanText(input.studentId);
    if (requestedStudentId) {
      if (!wardStudentIds.includes(requestedStudentId)) return { ok: false, error: 'Not authorized for selected ward' };
      selectedStudentId = requestedStudentId;
    } else if (wardStudentIds.length === 1) {
      selectedStudentId = wardStudentIds[0];
    }
  }

  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'detail',selectedStudentId))
    return {ok:false,error:'Circular not found'};
  const detailRes = await db.query(
    `SELECT
       c.id::text AS circular_id,
       c.circular_code,
       c.title,
       c.content_text,
       c.circular_type,
       c.priority_level,
       c.response_mode,
       c.status,
       c.requires_acknowledgement,
       c.requires_response,
       c.campus_id::text AS campus_id,
       cp.name AS campus_name,
       c.due_at,
       c.created_at,
       c.updated_at,
       COALESCE(up.display_name, '-') AS created_by_name
     FROM circulars c
     LEFT JOIN campuses cp ON cp.id = c.campus_id
     LEFT JOIN auth_profiles up ON up.id = c.created_by
     LEFT JOIN auth_accounts ac ON ac.id = up.account_id
     WHERE c.id = $1::uuid
       AND c.institution_id = $2::uuid
       AND c.soft_deleted = FALSE
       AND c.is_active = TRUE`,
    [circularId, scoped.institutionId]
  );
  if (!detailRes.rowCount) return { ok: false, error: 'Circular not found' };

  const [audienceRes, attachmentRes, ackRes, responseOptionsRes, myResponseRes, myMultiRes] = await Promise.all([
    db.query(
      `SELECT audience_type, role_code, profile_id::text AS profile_id, campus_id::text AS campus_id
       FROM circular_audience
       WHERE circular_id = $1::uuid
         AND is_active = TRUE
       ORDER BY created_at ASC`,
      [circularId]
    ),
    db.query(
      `SELECT id::text AS attachment_id, file_name, file_type, mime_type, file_url, storage_provider, created_at
       FROM circular_attachments
       WHERE circular_id = $1::uuid
       ORDER BY created_at DESC`,
      [circularId]
    ),
    db.query(
      `SELECT id::text AS ack_id, acked_at
       FROM circular_acknowledgements
       WHERE circular_id = $1::uuid
         AND profile_id = $2::uuid`,
      [circularId, cleanText(resolved.access.profileId)]
    ),
    db.query(
      `SELECT id::text AS option_id, option_code, option_label, sort_order, is_active
       FROM circular_response_options
       WHERE circular_id = $1::uuid
       ORDER BY sort_order ASC, created_at ASC`,
      [circularId]
    ),
    db.query(
      `SELECT id::text AS response_id, response_mode, yes_no_value, selected_option_id::text AS selected_option_id,
              free_text_value, quantity_value, consent_value, submitted_at
       FROM circular_responses
       WHERE circular_id = $1::uuid
         AND profile_id = $2::uuid
         AND student_id IS NOT DISTINCT FROM $3::uuid`,
      [circularId, cleanText(resolved.access.profileId), selectedStudentId || null]
    ),
    db.query(
      `SELECT msr.option_id::text AS option_id
       FROM circular_multi_select_responses msr
       JOIN circular_responses cr ON cr.id = msr.circular_response_id
       WHERE cr.circular_id = $1::uuid
         AND cr.profile_id = $2::uuid
         AND cr.student_id IS NOT DISTINCT FROM $3::uuid`,
      [circularId, cleanText(resolved.access.profileId), selectedStudentId || null]
    )
  ]);

  const myResponse = myResponseRes.rowCount ? myResponseRes.rows[0] : null;

  return {
    ok: true,
    row: {
      ...detailRes.rows[0],
      audience: canManage(resolved.access)?audienceRes.rows:[],
      attachments: attachmentRes.rows,
      ackedByMe: ackRes.rowCount > 0,
      ackedAt: ackRes.rows[0]?.acked_at || null,
      responseOptions: responseOptionsRes.rows,
      respondedByMe: Boolean(myResponse),
      myResponse: myResponse
        ? {
            ...myResponse,
            multiSelectOptionIds: myMultiRes.rows.map((x: any) => cleanText(x.option_id)).filter(Boolean)
          }
        : null
    }
  };
}

export async function acknowledgeCircular(input: {
  token: string;
  institutionId?: string;
  circularId: string;
  remarks?: string;
}): Promise<{ ok: true; ackId: string; ackedAt: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canAcknowledge(resolved.access)) return { ok: false, error: 'Not allowed to acknowledge circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);

  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'respond'))
    return {ok:false,error:'Circular not found'};
  const exists = await db.query(
    `SELECT id::text AS id, response_mode, requires_acknowledgement
     FROM circulars
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND soft_deleted = FALSE
       AND is_active = TRUE`,
    [circularId, scoped.institutionId]
  );
  if (!exists.rowCount) return { ok: false, error: 'Circular not found' };

  const circular = exists.rows[0];
  if (circular.response_mode !== 'NONE' && circular.response_mode !== 'ACKNOWLEDGE') {
    return { ok: false, error: 'Circular requires structured response, not acknowledgement' };
  }
  if (!circular.requires_acknowledgement) return { ok: false, error: 'Circular does not require acknowledgement' };

  const upsertRes = await db.query(
    `INSERT INTO circular_acknowledgements
      (circular_id, profile_id, acked_at, remarks, created_at)
     VALUES ($1::uuid, $2::uuid, NOW(), NULLIF($3,''), NOW())
     ON CONFLICT (circular_id, profile_id)
     DO NOTHING
     RETURNING id::text AS ack_id, acked_at`,
    [circularId, cleanText(resolved.access.profileId), cleanText(input.remarks)]
  );

  if (!upsertRes.rowCount) return { ok: false, error: 'Acknowledgement already exists' };

  await addAuditLog({
    institutionId: scoped.institutionId,
    circularId,
    action: 'ACKNOWLEDGE',
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
  });

  return {
    ok: true,
    ackId: cleanText(upsertRes.rows[0]?.ack_id),
    ackedAt: String(upsertRes.rows[0]?.acked_at || '')
  };
}

export async function submitCircularResponse(input: {
  token: string;
  institutionId?: string;
  studentId?: string;
  circularId: string;
  responseMode: string;
  yesNoValue?: boolean;
  selectedOptionId?: string;
  freeTextValue?: string;
  quantityValue?: number;
  consentValue?: boolean;
  multiSelectOptionIds?: string[];
}): Promise<{ ok: true; responseId: string; submittedAt: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  const activeRoleCode = normalizeRoleCode(resolved.access.roleCode);
  const allowScopedResponse = activeRoleCode === 'PARENT' || activeRoleCode === 'STUDENT';
  if (!canResponse(resolved.access)) {
    return { ok: false, error: 'Not allowed to submit circular responses' };
  }

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);
  const responseMode = cleanText(input.responseMode).toUpperCase();
  let selectedStudentId = '';
  if (allowScopedResponse) {
    const wardStudentIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
    const requestedStudentId = cleanText(input.studentId);
    if (requestedStudentId) {
      if (!wardStudentIds.includes(requestedStudentId)) return { ok: false, error: 'Not authorized for selected ward' };
      selectedStudentId = requestedStudentId;
    } else if (wardStudentIds.length === 1) {
      selectedStudentId = wardStudentIds[0];
    } else if (wardStudentIds.length > 1) {
      return { ok: false, error: 'studentId is required for multi-ward responses' };
    }
  }

  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'respond',selectedStudentId))
    return {ok:false,error:'Circular not found'};
  // Validate circular exists and response mode matches
  const circularRes = await db.query(
    `SELECT response_mode, requires_response FROM circulars
     WHERE id = $1::uuid AND institution_id = $2::uuid AND soft_deleted = FALSE AND is_active = TRUE`,
    [circularId, scoped.institutionId]
  );
  if (!circularRes.rowCount) return { ok: false, error: 'Circular not found' };
  const circular = circularRes.rows[0];
  if (circular.response_mode !== responseMode) return { ok: false, error: 'Response mode mismatch' };
  if (!circular.requires_response) return { ok: false, error: 'Circular does not require response' };

  // Validate response based on mode
  if (responseMode === 'YES_NO' && input.yesNoValue === undefined) return { ok: false, error: 'yesNoValue required' };
  if (responseMode === 'SINGLE_SELECT' && !input.selectedOptionId) return { ok: false, error: 'selectedOptionId required' };
  if (responseMode === 'FREE_TEXT' && !input.freeTextValue?.trim()) return { ok: false, error: 'freeTextValue required' };
  if (responseMode === 'QUANTITY' && input.quantityValue === undefined) return { ok: false, error: 'quantityValue required' };
  if (responseMode === 'CONSENT' && input.consentValue === undefined) return { ok: false, error: 'consentValue required' };

  if(input.selectedOptionId&&responseMode!=='SINGLE_SELECT'||input.multiSelectOptionIds&&responseMode!=='MULTI_SELECT')
    return {ok:false,error:'Invalid option type'};
  if(responseMode==='SINGLE_SELECT'||responseMode==='MULTI_SELECT'){
    const options=input.selectedOptionId?[input.selectedOptionId]:input.multiSelectOptionIds||[];
    const valid=await db.query(`SELECT o.id FROM circular_response_options o JOIN circulars c ON c.id=o.circular_id
      WHERE c.institution_id=$1 AND c.id=$2 AND o.is_active AND o.id=ANY($3::uuid[])`,
      [scoped.institutionId,circularId,options]);
    if(!options.length||valid.rowCount!==options.length)return {ok:false,error:'Invalid circular option'};
  }
  const upsertRes = await db.query(
    `INSERT INTO circular_responses
      (circular_id, profile_id, student_id, response_mode, yes_no_value, selected_option_id, free_text_value, quantity_value, consent_value, submitted_at, updated_at)
     VALUES ($1::uuid, $2::uuid, NULLIF($3, '')::uuid, $4, $5, $6::uuid, $7, $8, $9, NOW(), NOW())
     ON CONFLICT (circular_id, profile_id, (COALESCE(student_id, '00000000-0000-0000-0000-000000000000'::uuid)))
     DO UPDATE SET
       response_mode = EXCLUDED.response_mode,
       yes_no_value = EXCLUDED.yes_no_value,
       selected_option_id = EXCLUDED.selected_option_id,
       free_text_value = EXCLUDED.free_text_value,
       quantity_value = EXCLUDED.quantity_value,
       consent_value = EXCLUDED.consent_value,
       updated_at = NOW()
     RETURNING id::text AS response_id, submitted_at`,
    [
      circularId,
      cleanText(resolved.access.profileId),
      selectedStudentId,
      responseMode,
      input.yesNoValue,
      input.selectedOptionId ? cleanText(input.selectedOptionId) : null,
      input.freeTextValue,
      input.quantityValue,
      input.consentValue
    ]
  );

  // Handle multi-select if applicable
  if (responseMode === 'MULTI_SELECT' && input.multiSelectOptionIds?.length) {
    await db.query(`DELETE FROM circular_multi_select_responses WHERE circular_response_id = $1::uuid`, [upsertRes.rows[0].response_id]);
    for (const optionId of input.multiSelectOptionIds) {
      await db.query(
        `INSERT INTO circular_multi_select_responses (circular_response_id, option_id) VALUES ($1::uuid, $2::uuid)`,
        [upsertRes.rows[0].response_id, cleanText(optionId)]
      );
    }
  }

  await addAuditLog({
    institutionId: scoped.institutionId,
    circularId,
    action: 'RESPONSE_SUBMITTED',
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
  });

  return {
    ok: true,
    responseId: cleanText(upsertRes.rows[0]?.response_id),
    submittedAt: String(upsertRes.rows[0]?.submitted_at || '')
  };
}

export async function remindCircular(input: {
  token: string;
  institutionId?: string;
  circularId: string;
  targetProfileIds?: string[];
}): Promise<{ ok: true; remindedCount: number } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canRemind(resolved.access)) return { ok: false, error: 'Not allowed to send circular reminders' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);

  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'manage'))
    return {ok:false,error:'Circular not found'};
  // Get circular details
  const circularRes = await db.query(
    `SELECT title, content_text FROM circulars
     WHERE id = $1::uuid AND institution_id = $2::uuid AND soft_deleted = FALSE AND is_active = TRUE`,
    [circularId, scoped.institutionId]
  );
  if (!circularRes.rowCount) return { ok: false, error: 'Circular not found' };
  const circular = circularRes.rows[0];

  const recipients=await circularRecipients(scoped.institutionId,circularId,resolved.access,true,input.targetProfileIds);
  const targetProfiles=recipients.targetProfileIds;
  if (!targetProfiles.length) return { ok: true, remindedCount: 0 };

  // Send reminder notification
  const notify = await sendCommunicationMessage({
    token: cleanText(input.token),
    title: `Reminder: ${cleanText(circular.title)}`,
    body: `This is a reminder for: ${cleanText(circular.content_text).slice(0, 4000)}`,
    threadType: 'CIRCULAR',
    messageType: 'CIRCULAR',
    priority: 'HIGH',
    notificationCode: 'CIRCULAR_REMINDER',
    campusId: recipients.campusId,
    targetProfileIds: targetProfiles
  }, 'publication', scoped.institutionId);

  // Update last_reminder_at for compliance status
  for (const profileId of targetProfiles) {
    await db.query(
      `INSERT INTO circular_compliance_status (circular_id, profile_id, last_reminder_at, updated_at)
       VALUES ($1::uuid, $2::uuid, NOW(), NOW())
       ON CONFLICT (circular_id, profile_id)
       DO UPDATE SET last_reminder_at = NOW(), updated_at = NOW()`,
      [circularId, profileId]
    );
  }

  await addAuditLog({
    institutionId: scoped.institutionId,
    circularId,
    action: 'REMINDER_SENT',
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode),
    metaJson: { targetCount: targetProfiles.length }
  });

  return {
    ok: true,
    remindedCount: notify.ok ? notify.recipientCount : 0
  };
}

export async function getCircularCompliance(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
      summary: {
        totalCirculars: number;
        publishedCirculars: number;
        totalAcknowledged: number;
        totalAudienceLinks: number;
      };
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canAnalytics(resolved.access)) return { ok: false, error: 'Not allowed to view circular compliance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const campusScoped = resolveCampusScope(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;

  const where = [
    'c.institution_id = $1::uuid',
    'c.soft_deleted = FALSE',
    'c.is_active = TRUE'
  ];
  const params: Array<string | number | string[] | null> = [scoped.institutionId,resolved.access.allowedCampusIds];
  where.push("c.circular_code NOT LIKE 'NTC-%'",'(c.campus_id IS NULL OR c.campus_id=ANY($2::uuid[]))');
  let idx = 3;
  if (campusScoped.campusId) {
    where.push(`(c.campus_id IS NULL OR c.campus_id = $${idx++}::uuid)`);
    params.push(campusScoped.campusId);
  }

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM circulars c
     WHERE ${where.join(' AND ')}`,
    params
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const rowsRes = await db.query(
    `SELECT
       c.id::text AS circular_id,
       c.title,
       c.status,
       c.circular_type,
       c.priority_level,
       c.created_at,
       c.due_at,
       (SELECT COUNT(*)::int FROM circular_audience a WHERE a.circular_id = c.id AND a.is_active = TRUE) AS audience_count,
       (SELECT COUNT(*)::int FROM circular_acknowledgements ca WHERE ca.circular_id = c.id) AS ack_count
     FROM circulars c
     WHERE ${where.join(' AND ')}
     ORDER BY c.created_at DESC
     LIMIT $${idx}
     OFFSET $${idx + 1}`,
    params.concat([pageSize, offset])
  );

  const summaryRes = await db.query(
    `WITH visible AS (SELECT c.id,c.status FROM circulars c WHERE ${where.join(' AND ')})
     SELECT count(*)::int AS total_circulars,
       count(*) FILTER (WHERE status='PUBLISHED')::int AS published_circulars,
       (SELECT count(*)::int FROM circular_acknowledgements a JOIN visible v ON v.id=a.circular_id) AS total_acknowledged,
       (SELECT count(*)::int FROM circular_audience a JOIN visible v ON v.id=a.circular_id WHERE a.is_active) AS total_audience_links
     FROM visible`,params
  );

  const s = summaryRes.rows[0] as any;
  return {
    ok: true,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rowsRes.rows as Array<Record<string, unknown>>,
    summary: {
      totalCirculars: Number(s?.total_circulars || 0),
      publishedCirculars: Number(s?.published_circulars || 0),
      totalAcknowledged: Number(s?.total_acknowledged || 0),
      totalAudienceLinks: Number(s?.total_audience_links || 0)
    }
  };
}

export async function getCircularResponses(input: {
  token: string;
  institutionId?: string;
  circularId: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canAnalytics(resolved.access)) return { ok: false, error: 'Not allowed to view circular responses' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;

  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'manage'))
    return {ok:false,error:'Circular not found'};
  // Verify circular exists
  const circularRes = await db.query(
    `SELECT id FROM circulars WHERE id = $1::uuid AND institution_id = $2::uuid AND soft_deleted = FALSE`,
    [circularId, scoped.institutionId]
  );
  if (!circularRes.rowCount) return { ok: false, error: 'Circular not found' };

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM circular_responses WHERE circular_id = $1::uuid`,
    [circularId]
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const rowsRes = await db.query(
    `SELECT
       cr.id::text AS response_id,
       cr.response_mode,
       cr.yes_no_value,
       cr.free_text_value,
       cr.quantity_value,
       cr.consent_value,
       cr.submitted_at,
       cro_single.option_label AS selected_option_label,
       COALESCE(up.display_name, ac.mobile, '-') AS responder_name,
       COALESCE((
         SELECT
           COALESCE(
             MAX(CASE WHEN apr.is_primary THEN r.role_code END),
             MIN(r.role_code)
           )
         FROM auth_profile_roles apr
         JOIN roles r ON r.id = apr.role_id
         WHERE apr.profile_id = cr.profile_id
           AND apr.is_active = TRUE
           AND r.is_active = TRUE
       ), '-') AS responder_role,
       NULLIF(
         ARRAY_REMOVE(array_agg(cro.option_label ORDER BY cro.sort_order), NULL),
         ARRAY[]::text[]
       ) AS multi_select_labels
     FROM circular_responses cr
     LEFT JOIN auth_profiles up ON up.id = cr.profile_id
     LEFT JOIN auth_accounts ac ON ac.id = up.account_id
     LEFT JOIN circular_response_options cro_single ON cro_single.id = cr.selected_option_id AND cro_single.circular_id=cr.circular_id
     LEFT JOIN circular_multi_select_responses msr ON msr.circular_response_id = cr.id
     LEFT JOIN circular_response_options cro ON cro.id = msr.option_id AND cro.circular_id=cr.circular_id
     WHERE cr.circular_id = $1::uuid
     GROUP BY cr.id, up.display_name, ac.mobile, cro_single.option_label
     ORDER BY cr.submitted_at DESC
     LIMIT $2 OFFSET $3`,
    [circularId, pageSize, offset]
  );

  return {
    ok: true,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rowsRes.rows as Array<Record<string, unknown>>
  };
}
