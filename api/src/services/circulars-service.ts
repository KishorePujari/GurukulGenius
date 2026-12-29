import * as family from '../repositories/family-communication.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import {randomUUID} from 'node:crypto';
import {saveFile} from './managed-files.js';
import { linkedStudentIdsForProfile } from '../repositories/timetable.js';
import { requestedScope } from './tenant-access-service.js';
import { db, db as pool } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';
import { sendCommunicationMessage } from './notifications-service.js';

type CircularStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type CircularType = 'INFORMATION' | 'ACKNOWLEDGEMENT' | 'CONSENT' | 'POLL' | 'REGISTRATION' | 'FEEDBACK' | 'QUANTITY';
type PriorityLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
type ResponseMode = 'NONE' | 'ACKNOWLEDGE' | 'YES_NO' | 'SINGLE_SELECT' | 'MULTI_SELECT' | 'FREE_TEXT' | 'QUANTITY' | 'CONSENT';

const VIEW_ANY = ['circular.view', 'circular.manage'];
const MANAGE_ANY = ['circular.manage'];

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
  return family.enabled(access)&&hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return family.enabled(access)&&!['PARENT','STUDENT'].includes(access.roleCode)&&hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canAnalytics(access: TenantAccessProfile): boolean {
  return canManage(access);
}

function canAcknowledge(access: TenantAccessProfile): boolean {
  return canView(access);
}

function canResponse(access: TenantAccessProfile): boolean {
  return canView(access);
}

function canRemind(access: TenantAccessProfile): boolean {
  return canManage(access);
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
  return family.institutionAdmin(actor);
}

export async function permitsCircular(actor:TenantAccessProfile,school:string,id:string,mode:'manage'|'detail'|'respond',student='',client:Client=db){
  const manager=mode!=='respond'&&canManage(actor);
  if(!family.enabled(actor))return false;
  const result=await client.query(`SELECT FROM circulars c WHERE c.institution_id=$1 AND c.id=$2
    AND NOT c.soft_deleted AND c.is_active AND c.circular_code NOT LIKE 'NTC-%'
    AND (( $3 AND (c.campus_id=ANY($4::uuid[]) OR (c.campus_id IS NULL AND $5))
       AND ($6 OR c.created_by=$7))
      OR ($8 AND c.status='PUBLISHED' AND (c.expires_at IS NULL OR c.expires_at>now())
        AND EXISTS(SELECT FROM circular_targets($1,$2) t WHERE profile_id=$7 AND role_code=$9
          AND ($10::uuid IS NULL OR student_id=$10))))`,
    [school,id,manager,actor.allowedCampusIds,wholeSchool(actor),family.leadership(actor),actor.profileId,mode!=='manage',actor.roleCode,student||null]);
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
},db:Client=pool): Promise<void> {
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
  directory?:string;sections?:string;
}): Promise<
  | {
      ok: true;
      editor?:unknown;directory?:unknown;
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
    editor:canManage(resolved.access)?await family.editor(db,scoped.institutionId,resolved.access):undefined,
    directory:canManage(resolved.access)&&input.directory!==undefined&&campusScoped.campusId?
      await family.directory(db,scoped.institutionId,resolved.access,campusScoped.campusId,input.sections?.split(',').filter(Boolean)||[],input.directory):undefined,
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
  forMe?: boolean; bucket?:string;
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
    where.push("c.status='PUBLISHED' AND (c.expires_at IS NULL OR c.expires_at>now())",
      `EXISTS(SELECT FROM circular_targets(c.institution_id,c.id) t WHERE t.role_code=$${idx} AND t.profile_id=$${idx+1}
        AND ($${idx+2}::uuid IS NULL OR t.student_id=$${idx+2}))`);
    params.push(activeRoleCode,resolved.access.profileId,selectedStudentId||null);
    idx+=3;
    if(input.bucket==='pending'||input.bucket==='completed'){
      where.push(`EXISTS(SELECT FROM circular_progress(c.institution_id,c.id) p WHERE $${idx-2}::uuid=ANY(p.profiles)
        AND p.done=${input.bucket==='completed'} AND ($${idx-1}::uuid IS NULL OR p.unit_id=$${idx-1} OR p.unit_id=$${idx-2}))`);
    }
  }else{
    if(!family.leadership(resolved.access)){where.push('c.created_by=$'+idx++);params.push(resolved.access.profileId);}
    if(!wholeSchool(resolved.access))where.push('c.campus_id IS NOT NULL');
    if(input.bucket==='approval')where.push('c.awaiting_approval');
    if(input.bucket==='scheduled')where.push("c.status='DRAFT' AND c.send_at IS NOT NULL AND c.approved_by IS NOT NULL");
    if(input.bucket==='drafts')where.push("c.status='DRAFT' AND NOT c.awaiting_approval AND c.approved_by IS NULL");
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
       c.id::text AS circular_id,c.published_on,c.circular_revision,c.pinned,c.send_at,c.expires_at,c.awaiting_approval,c.private_poll,c.allow_changes,
       c.approved_by IS NOT NULL AS approved,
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
       EXISTS(SELECT FROM circular_progress(c.institution_id,c.id) g WHERE g.unit_id=$${idx+1}::uuid
         AND $${idx}::uuid=ANY(g.profiles) AND g.acked_at IS NOT NULL) OR EXISTS(
         SELECT 1 FROM circular_acknowledgements ca
         WHERE ${activeRoleCode==='PARENT'?'FALSE':'TRUE'} AND ca.circular_id = c.id
           AND ca.profile_id = $${idx}::uuid
       ) AS acked_by_me,
       (NOT c.both_guardians AND EXISTS(SELECT FROM circular_progress(c.institution_id,c.id) g WHERE g.unit_id=$${idx+1}::uuid
         AND $${idx}::uuid=ANY(g.profiles) AND g.responded_at IS NOT NULL)) OR EXISTS(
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
       progress.responses AS response_count,progress.acks AS ack_count,progress.reads AS read_count,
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
       progress.audience AS audience_count
     FROM circulars c
     CROSS JOIN LATERAL (SELECT count(*)::int audience,count(acked_at)::int acks,count(read_at)::int reads,
       count(responded_at)::int responses FROM circular_progress(c.institution_id,c.id)) progress
     LEFT JOIN campuses cp ON cp.id = c.campus_id
     LEFT JOIN auth_profiles up ON up.id = c.created_by
     WHERE ${where.join(' AND ')}
     ORDER BY c.pinned DESC,COALESCE(c.published_on,c.created_at) DESC, c.created_at DESC, c.id DESC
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
      publishedAt:row.published_on,revision:row.circular_revision,pinned:row.pinned,sendAt:row.send_at,expiresAt:row.expires_at,awaitingApproval:row.awaiting_approval,
      scheduled:row.approved&&!!row.send_at,privatePoll:row.private_poll,allowChanges:row.allow_changes,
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
      responseCount: Number(row.response_count || 0),ackCount:row.ack_count,readCount:row.read_count,
      responseSummary: row.private_poll?'Anonymous poll':cleanText(row.response_summary),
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
  revision?:number;sectionIds?:string[];learnerIds?:string[];groupName?:string;sendAt?:string;expiresAt?:string;
  pinned?:boolean;privatePoll?:boolean;allowChanges?:boolean;bothGuardians?:boolean;files?:{name:string;data:string}[];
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

  const a=resolved.access,school=scoped.institutionId,campus=campusScoped.campusId||'';
  const sections=input.sectionIds||[],learners=input.learnerIds||[];
  const send=input.sendAt||null,expiry=input.expiresAt||null;
  if([dueAt,send,expiry].some(value=>value&&!Number.isFinite(Date.parse(value))))return {ok:false,error:'Invalid date'};
  if(send&&dueAt&&Date.parse(send)>=Date.parse(dueAt)||expiry&&Date.parse(expiry)<=Math.max(Date.now(),Date.parse(send||'')||0,Date.parse(dueAt)||0))
    return {ok:false,error:'Check publication, deadline and expiry dates.'};
  const choice=['SINGLE_SELECT','MULTI_SELECT'].includes(responseMode);
  if(input.privatePoll&&(!choice||input.allowChanges)||input.bothGuardians&&responseMode!=='CONSENT')
    return {ok:false,error:'Invalid response settings'};
  if(choice&&responseOptions.length<2||new Set(responseOptions.map(o=>o.optionCode)).size!==responseOptions.length)
    return {ok:false,error:'Provide distinct answer options.'};
  if(circularType==='CONSENT'&&responseMode!=='CONSENT')return {ok:false,error:'Consent requires a guardian decision.'};
  return transaction(async client=>{
    await family.validate(client,school,a,campus,sections,learners,targetRoles,targetProfileIds);
    const old=circularId?(await client.query(`SELECT * FROM circulars c WHERE institution_id=$1 AND id=$2 AND is_active AND NOT soft_deleted
      AND circular_code NOT LIKE 'NTC-%' AND NOT EXISTS(SELECT FROM fee_special_collections WHERE institution_id=$1 AND circular_id=$2)
      FOR UPDATE`,[school,circularId])).rows[0]:null;
    if(circularId&&(!old||!await permitsCircular(a,school,circularId,'manage','',client)))throw new SetupConflict('Circular not found');
    if(old&&input.revision&&old.circular_revision!==input.revision)throw new SetupConflict('Circular changed. Reopen before saving.');
    if(old&&old.status!=='DRAFT')throw new SetupConflict('Withdraw this publication and use a copy for a corrected message.');
    const id=circularId||randomUUID();
    const structured=!['NONE','ACKNOWLEDGE'].includes(responseMode);
    const ack=!structured&&(responseMode==='ACKNOWLEDGE'||!!input.requiresAcknowledgement);
    await client.query(`INSERT INTO circulars(id,institution_id,campus_id,circular_code,title,content_text,circular_type,priority_level,
      response_mode,due_at,requires_acknowledgement,requires_response,status,created_by,updated_by,section_ids,learner_ids,
      send_at,expires_at,pinned,private_poll,allow_changes,both_guardians)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,$15,$16,$17,$18,$19,$20,$21,$22)
      ON CONFLICT(id) DO UPDATE SET campus_id=excluded.campus_id,title=excluded.title,content_text=excluded.content_text,
      circular_type=excluded.circular_type,priority_level=excluded.priority_level,response_mode=excluded.response_mode,
      due_at=excluded.due_at,requires_acknowledgement=excluded.requires_acknowledgement,requires_response=excluded.requires_response,
      status=excluded.status,updated_by=excluded.updated_by,updated_at=now(),section_ids=excluded.section_ids,learner_ids=excluded.learner_ids,
      send_at=excluded.send_at,expires_at=excluded.expires_at,pinned=excluded.pinned,private_poll=excluded.private_poll,
      allow_changes=excluded.allow_changes,both_guardians=excluded.both_guardians,circular_revision=circulars.circular_revision+1,
      approved_by=NULL,awaiting_approval=false WHERE circulars.institution_id=excluded.institution_id`,
      [id,school,campus||null,'CIR-'+id,title,contentText,circularType,priorityLevel,responseMode,dueAt||null,ack,structured,
       status==='ARCHIVED'?'ARCHIVED':'DRAFT',a.profileId,sections,learners,send,expiry,!!input.pinned,!!input.privatePoll,!!input.allowChanges,!!input.bothGuardians]);
    await replaceAudience({circularId:id,targetRoles,targetProfileIds,institutionId:school,campusId:campus},client);
    await replaceResponseOptions({circularId:id,responseMode,options:responseOptions},client);
    if(input.groupName&&campus)await client.query(`INSERT INTO circular_groups VALUES($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT(institution_id,campus_id,profile_id,name) DO UPDATE SET sections=excluded.sections,learners=excluded.learners,
      roles=excluded.roles,profiles=excluded.profiles`,[school,campus,a.profileId,input.groupName,sections,learners,targetRoles,targetProfileIds]);
    for(const file of input.files||[]){
      const match=/^data:([^;]+);base64,(.+)$/.exec(file.data);
      const ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf','audio/mpeg':'mp3','video/mp4':'mp4'};
      if(!match||!Object.hasOwn(ext,match[1]))throw new SetupConflict('Unsupported attachment.');
      const path='/uploads/circular-attachments/'+id+'-'+randomUUID()+'.'+ext[match[1]];
      const ref=await saveFile(school,a.accountId,path,Buffer.from(match[2],'base64'),client,campus||null);
      await client.query('INSERT INTO circular_attachments(circular_id,file_name,mime_type,file_url,created_by) VALUES($1,$2,$3,$4,$5)',
        [id,file.name,ref.mime,path,a.profileId]);
    }
    await addAuditLog({institutionId:school,circularId:id,actorProfileId:a.profileId,actorRoleCode:a.roleCode,action:old?'UPDATE':'CREATE',
      metaJson:old?{previousTitle:old.title,previousMessage:old.content_text}:{}},client);
    if(status==='PUBLISHED')return publishLocked(client,school,id,a);
    return {ok:true as const,circularId:id,status};
  }).catch(workflowError);
}

function workflowError(e:unknown){
  if(e instanceof SetupConflict)return {ok:false as const,error:e.message};
  throw e;
}

async function replaceResponseOptions(input: {
  circularId: string;
  responseMode: ResponseMode;
  options: Array<{ optionCode: string; optionLabel: string; sortOrder: number; isActive: boolean }>;
},db:Client=pool): Promise<void> {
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
},db:Client=pool): Promise<void> {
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

async function circularRecipients(school:string,id:string,actor:TenantAccessProfile,pending:boolean,targets?:string[]){
  const row=(await db.query(`SELECT campus_id FROM circulars WHERE institution_id=$1 AND id=$2 AND status='PUBLISHED'
    AND (expires_at IS NULL OR expires_at>now()) AND (due_at IS NULL OR due_at>now())`,[school,id])).rows[0];
  return {campusId:row?.campus_id,targetProfileIds:row?await family.targets(db,school,id,pending,targets):[]};
}

async function publishLocked(c:Client,school:string,id:string,a:TenantAccessProfile,revision?:number){
  const row=(await c.query('SELECT * FROM circulars WHERE institution_id=$1 AND id=$2 FOR UPDATE',[school,id])).rows[0];
  if(!row||!await permitsCircular(a,school,id,'manage','',c))throw new SetupConflict('Circular not found');
  if(row.status==='PUBLISHED')return {ok:true as const,circularId:id,status:'PUBLISHED' as const,notification:'Already published'};
  if(row.status!=='DRAFT'||revision&&revision!==row.circular_revision)throw new SetupConflict('Circular changed. Reopen it.');
  if(row.expires_at&&row.expires_at<=new Date())throw new SetupConflict('Check expiry date.');
  const creator=(await c.query(`SELECT FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id
    WHERE pr.profile_id=$1 AND pr.is_active AND r.role_code='TEACHER'`,[row.created_by])).rowCount;
  const approval=!!creator&&(await family.policy(c,school)).teacher_approval;
  const pending=approval&&!family.leadership(a);
  const scheduled=row.send_at&&row.send_at>new Date();
  if(row.awaiting_approval&&family.leadership(a)&&!revision)throw new SetupConflict('Review the current revision before approval.');
  await c.query(`UPDATE circulars SET awaiting_approval=$3,approved_by=$4,updated_at=now()
    WHERE institution_id=$1 AND id=$2`,[school,id,pending,pending?null:a.profileId]);
  if(!pending&&!scheduled)await family.release(c,school,id,a.profileId);
  await addAuditLog({institutionId:school,circularId:id,actorProfileId:a.profileId,actorRoleCode:a.roleCode,
    action:pending?'APPROVAL_REQUEST':approval?'APPROVE':scheduled?'SCHEDULE':'PUBLISH'},c);
  const any=(await c.query('SELECT FROM circular_targets($1,$2) LIMIT 1',[school,id])).rowCount;
  return {ok:true as const,circularId:id,status:pending||scheduled?'DRAFT' as const:'PUBLISHED' as const,
    notification:pending?'Sent for approval':scheduled?'Scheduled':any?'Published. Notifications queued.':'No matching recipients'};
}

export async function publishCircular(input:{token:string;institutionId?:string;circularId?:string;revision?:number;withdraw?:boolean;policy?:{teacherApproval:boolean;reminders:boolean}}){
  const auth=await resolveTenantAccessFromToken({token:input.token,...requestedScope(input)});
  if(!auth.ok)return auth;
  const a=auth.access;
  if(!canManage(a))return {ok:false as const,error:'Not allowed to publish circulars'};
  const scope=resolveInstitutionScope(a,input.institutionId);
  if(!scope.ok)return scope;
  const school=scope.institutionId,id=input.circularId;
  return transaction(async c=>{
    if(input.policy){
      if(!family.institutionAdmin(a))throw new SetupConflict('Not authorized for school settings');
      await c.query(`INSERT INTO circular_policy(institution_id,teacher_approval,reminders,updated_by) VALUES($1,$2,$3,$4)
        ON CONFLICT(institution_id) DO UPDATE SET teacher_approval=excluded.teacher_approval,reminders=excluded.reminders,
        updated_by=excluded.updated_by,updated_at=now()`,[school,input.policy.teacherApproval,input.policy.reminders,a.profileId]);
      await addAuditLog({institutionId:school,actorProfileId:a.profileId,actorRoleCode:a.roleCode,action:'POLICY',metaJson:input.policy},c);
      return {ok:true as const};
    }
    if(!id)throw new SetupConflict('Circular required');
    if(!input.withdraw)return publishLocked(c,school,id,a,input.revision);
    if(!await permitsCircular(a,school,id,'manage','',c))throw new SetupConflict('Circular not found');
    const result=await c.query(`UPDATE circulars SET status='ARCHIVED',updated_at=now(),send_at=NULL,reminder_at=NULL,awaiting_approval=false,
      circular_revision=circular_revision+1 WHERE institution_id=$1 AND id=$2 AND circular_revision=$3
      AND NOT EXISTS(SELECT FROM fee_special_collections WHERE circular_id=$2 AND institution_id=$1)`,[school,id,input.revision]);
    if(!result.rowCount)throw new SetupConflict('Circular changed or managed by collections.');
    await addAuditLog({institutionId:school,circularId:id,actorProfileId:a.profileId,actorRoleCode:a.roleCode,action:'WITHDRAW'},c);
    return {ok:true as const,circularId:id,status:'ARCHIVED' as const,notification:'Withdrawn'};
  }).catch(workflowError);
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
       c.due_at,c.institution_id,c.send_at,c.expires_at,c.pinned,c.circular_revision,c.section_ids,c.learner_ids,
       c.allow_changes,c.private_poll,c.both_guardians,c.awaiting_approval,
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

  const managing=canManage(resolved.access)&&await permitsCircular(resolved.access,scoped.institutionId,circularId,'manage');
  const targeted=await permitsCircular(resolved.access,scoped.institutionId,circularId,'respond',selectedStudentId);
  if(targeted)await family.record(db,scoped.institutionId,circularId,resolved.access,false,selectedStudentId);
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

  const row=detailRes.rows[0];
  const shared=targeted&&!row.both_guardians?await family.shared(db,scoped.institutionId,circularId,resolved.access,selectedStudentId):null;
  const myResponse = myResponseRes.rows[0]||shared;
  if(shared&&!myResponseRes.rowCount){
    myMultiRes.rows=(await db.query('SELECT option_id FROM circular_multi_select_responses WHERE circular_response_id=$1',[shared.id])).rows;
    delete shared.profile_id;
    delete shared.id;
  }
  if(!managing){delete row.learner_ids;delete row.section_ids;}
  const progress=targeted&&selectedStudentId&&activeRoleCode==='PARENT'?(await db.query(
    'SELECT acked_at FROM circular_progress($1,$2) WHERE unit_id=$3 AND $4=ANY(profiles)',
    [scoped.institutionId,circularId,selectedStudentId,resolved.access.profileId])).rows[0]:null;

  return {
    ok: true,
    row: {
      ...detailRes.rows[0],
      managing,targeted,sharedResponse:!!shared&&!myResponseRes.rowCount,
      audience: managing?audienceRes.rows:[],
      attachments: attachmentRes.rows,
      ackedByMe: activeRoleCode==='PARENT'?!!progress?.acked_at:ackRes.rowCount > 0,
      ackedAt: activeRoleCode==='PARENT'?progress?.acked_at||null:ackRes.rows[0]?.acked_at || null,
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
  remarks?: string;studentId?:string;readOnly?:boolean;revision?:number;
}): Promise<{ ok: true; ackId: string; ackedAt: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canAcknowledge(resolved.access)) return { ok: false, error: 'Not allowed to acknowledge circulars' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const circularId = cleanText(input.circularId);

  let student='';
  if(resolved.access.roleCode==='PARENT'){
    const wards=await linkedStudentIdsForProfile(scoped.institutionId,resolved.access);
    student=input.studentId||(wards.length===1?wards[0]:'');
    if(!student||!wards.includes(student))return {ok:false,error:'Select a linked student.'};
  }
  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'respond',student))
    return {ok:false,error:'Circular not found'};
  return transaction(async db=>{
  const exists = await db.query(
    `SELECT id::text AS id, response_mode, requires_acknowledgement,due_at,circular_revision
     FROM circulars
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND soft_deleted = FALSE
       AND is_active = TRUE FOR SHARE`,
    [circularId, scoped.institutionId]
  );
  if (!exists.rowCount) return { ok: false as const, error: 'Circular not found' };

  const circular = exists.rows[0];
  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'respond',student,db)||input.revision&&input.revision!==circular.circular_revision)
    throw new SetupConflict('Circular changed. Refresh before responding.');
  if(!input.readOnly&&circular.due_at&&circular.due_at<=new Date())throw new SetupConflict('The deadline has passed.');
  if(input.readOnly){
    await family.record(db,scoped.institutionId,circularId,resolved.access,false,student);
    return {ok:true as const,ackId:'',ackedAt:''};
  }
  if (circular.response_mode !== 'NONE' && circular.response_mode !== 'ACKNOWLEDGE') {
    return { ok: false as const, error: 'Circular requires structured response, not acknowledgement' };
  }
  if (!circular.requires_acknowledgement) return { ok: false as const, error: 'Circular does not require acknowledgement' };

  const upsertRes = await db.query(
    `INSERT INTO circular_acknowledgements
      (circular_id, profile_id, acked_at, remarks, created_at)
     VALUES ($1::uuid, $2::uuid, NOW(), NULLIF($3,''), NOW())
     ON CONFLICT (circular_id, profile_id)
     DO NOTHING
     RETURNING id::text AS ack_id, acked_at`,
    [circularId, cleanText(resolved.access.profileId), cleanText(input.remarks)]
  );

  await family.record(db,scoped.institutionId,circularId,resolved.access,true,student);
  if(!upsertRes.rowCount)return {ok:true as const,ackId:'',ackedAt:''};

  await addAuditLog({
    institutionId: scoped.institutionId,
    circularId,
    action: 'ACKNOWLEDGE',
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
  },db);

  return {
    ok: true as const,
    ackId: cleanText(upsertRes.rows[0]?.ack_id),
    ackedAt: String(upsertRes.rows[0]?.acked_at || '')
  };
  }).catch(workflowError);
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
  consentValue?: boolean;revision?:number;offline?:boolean;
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
  return transaction(async db=>{
  const circularRes = await db.query(
    `SELECT circular_type,response_mode,requires_response,due_at,circular_revision,allow_changes,both_guardians,private_poll FROM circulars
     WHERE id = $1::uuid AND institution_id = $2::uuid AND soft_deleted = FALSE AND is_active = TRUE FOR UPDATE`,
    [circularId, scoped.institutionId]
  );
  if (!circularRes.rowCount) return { ok: false as const, error: 'Circular not found' };
  const circular = circularRes.rows[0];
  if(!await permitsCircular(resolved.access,scoped.institutionId,circularId,'respond',selectedStudentId,db)||
    input.revision&&input.revision!==circular.circular_revision)throw new SetupConflict('Circular changed. Refresh before responding.');
  if(circular.due_at&&circular.due_at<=new Date())throw new SetupConflict('The deadline has passed.');
  if(responseMode==='CONSENT'&&activeRoleCode!=='PARENT')throw new SetupConflict('Not allowed to give guardian consent');
  const shared=circular.both_guardians?null:await family.shared(db,scoped.institutionId,circularId,resolved.access,selectedStudentId);
  const prior=(await db.query(`SELECT r.*,ARRAY(SELECT option_id FROM circular_multi_select_responses WHERE circular_response_id=r.id) AS choices
    FROM circular_responses r WHERE circular_id=$1 AND profile_id=$2 AND student_id IS NOT DISTINCT FROM $3::uuid`,
    [circularId,resolved.access.profileId,selectedStudentId||null])).rows[0];
  if(input.offline&&circular.circular_type!=='POLL')throw new SetupConflict('Only polls can be answered offline');
  if(input.offline&&prior&&(circular.private_poll||prior.selected_option_id===input.selectedOptionId||
    responseMode==='MULTI_SELECT'&&JSON.stringify(prior.choices.sort())===JSON.stringify(input.multiSelectOptionIds?.slice().sort())))
    return {ok:true as const,responseId:prior.id,submittedAt:String(prior.submitted_at)};
  if((shared&&!prior)||prior&&!circular.allow_changes)throw new SetupConflict('Already answered. Refresh to see the recorded response.');
  if (circular.response_mode !== responseMode) return { ok: false as const, error: 'Response mode mismatch' };
  if (!circular.requires_response) return { ok: false as const, error: 'Circular does not require response' };

  // Validate response based on mode
  if (responseMode === 'YES_NO' && input.yesNoValue === undefined) return { ok: false as const, error: 'yesNoValue required' };
  if (responseMode === 'SINGLE_SELECT' && !input.selectedOptionId) return { ok: false as const, error: 'selectedOptionId required' };
  if (responseMode === 'FREE_TEXT' && !input.freeTextValue?.trim()) return { ok: false as const, error: 'freeTextValue required' };
  if (responseMode === 'QUANTITY' && input.quantityValue === undefined) return { ok: false as const, error: 'quantityValue required' };
  if (responseMode === 'CONSENT' && input.consentValue === undefined) return { ok: false as const, error: 'consentValue required' };

  if(input.selectedOptionId&&responseMode!=='SINGLE_SELECT'||input.multiSelectOptionIds&&responseMode!=='MULTI_SELECT')
    return {ok:false as const,error:'Invalid option type'};
  if(responseMode==='SINGLE_SELECT'||responseMode==='MULTI_SELECT'){
    const options=input.selectedOptionId?[input.selectedOptionId]:input.multiSelectOptionIds||[];
    const valid=await db.query(`SELECT o.id FROM circular_response_options o JOIN circulars c ON c.id=o.circular_id
      WHERE c.institution_id=$1 AND c.id=$2 AND o.is_active AND o.id=ANY($3::uuid[])`,
      [scoped.institutionId,circularId,options]);
    if(!options.length||valid.rowCount!==options.length)return {ok:false as const,error:'Invalid circular option'};
  }
  await family.record(db,scoped.institutionId,circularId,resolved.access,false,selectedStudentId);
  if(circular.private_poll){
    await db.query(`INSERT INTO circular_ballots(institution_id,campus_id,circular_id,choices)
      SELECT institution_id,campus_id,id,$3 FROM circulars WHERE institution_id=$1 AND id=$2`,
      [scoped.institutionId,circularId,input.selectedOptionId?[input.selectedOptionId]:input.multiSelectOptionIds]);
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
      responseMode==='YES_NO'?input.yesNoValue:null,
      !circular.private_poll&&input.selectedOptionId ? cleanText(input.selectedOptionId) : null,
      responseMode==='FREE_TEXT'?input.freeTextValue:null,
      responseMode==='QUANTITY'?input.quantityValue:null,
      responseMode==='CONSENT'?input.consentValue:null
    ]
  );

  // Handle multi-select if applicable
  if (!circular.private_poll&&responseMode === 'MULTI_SELECT' && input.multiSelectOptionIds?.length) {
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
    action: 'RESPONSE_SUBMITTED',metaJson:prior?{previous:prior}:{},
    actorProfileId: cleanText(resolved.access.profileId),
    actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
  },db);

  return {
    ok: true as const,
    responseId: cleanText(upsertRes.rows[0]?.response_id),
    submittedAt: String(upsertRes.rows[0]?.submitted_at || '')
  };
  }).catch(workflowError);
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
    `SELECT id FROM circulars
     WHERE id = $1::uuid AND institution_id = $2::uuid AND soft_deleted = FALSE AND is_active = TRUE`,
    [circularId, scoped.institutionId]
  );
  if (!circularRes.rowCount) return { ok: false, error: 'Circular not found' };
  const recipients=await circularRecipients(scoped.institutionId,circularId,resolved.access,true,input.targetProfileIds);
  const targetProfiles=recipients.targetProfileIds;
  if (!targetProfiles.length) return { ok: true, remindedCount: 0 };

  // Send reminder notification
  const notify = await sendCommunicationMessage({
    token: cleanText(input.token),
    title: 'Circular reminder',
    body: 'Open Circulars to complete the pending action.',
    threadType: 'CIRCULAR',
    messageType: 'CIRCULAR',
    priority: 'HIGH',
    notificationCode: 'CIRCULAR_REMINDER',
    metaJson:{circularId},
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

  if(!family.leadership(resolved.access)){where.push('c.created_by=$'+idx++);params.push(resolved.access.profileId);}
  if(!wholeSchool(resolved.access))where.push('c.campus_id IS NOT NULL');
  const countRes=await db.query(`SELECT COUNT(*)::int AS total FROM circulars c WHERE ${where.join(' AND ')}`,params);
  const total=Number(countRes.rows[0]?.total||0);
  const rowsRes = await db.query(
    `SELECT
       c.id::text AS circular_id,
       c.title,
       c.status,
       c.circular_type,
       c.priority_level,
       c.created_at,
       c.due_at,
       progress.audience_count,progress.ack_count,progress.pending_count
     FROM circulars c CROSS JOIN LATERAL (SELECT count(*)::int audience_count,count(acked_at)::int ack_count,count(*) FILTER(WHERE NOT done)::int pending_count
        FROM circular_progress(c.institution_id,c.id)) progress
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
       coalesce(sum(progress.acks),0)::int AS total_acknowledged,
       coalesce(sum(progress.recipients),0)::int AS total_audience_links
     FROM visible v CROSS JOIN LATERAL (SELECT count(acked_at) acks,count(*) recipients FROM circular_progress($1,v.id)) progress`,params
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
      tracking?:unknown;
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
    `SELECT id,campus_id,private_poll FROM circulars WHERE id = $1::uuid AND institution_id = $2::uuid AND soft_deleted = FALSE`,
    [circularId, scoped.institutionId]
  );
  if (!circularRes.rowCount) return { ok: false, error: 'Circular not found' };

  const tracking=await family.report(db,scoped.institutionId,circularId);
  if(circularRes.rows[0].private_poll)return {ok:true,tracking,page,pageSize,total:0,totalPages:1,rows:[]};
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM circular_responses WHERE circular_id = $1::uuid`,
    [circularId]
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const rowsRes = await db.query(
    `SELECT
       cr.id::text AS response_id,
       (SELECT st.full_name FROM students st WHERE st.id=cr.student_id AND st.institution_id=$4 AND ($5::uuid IS NULL OR st.campus_id=$5)) AS student_name,
       cr.response_mode,
       cr.yes_no_value,
       cr.free_text_value,
       cr.quantity_value,
       cr.consent_value,
       cr.submitted_at,
       cro_single.option_label AS selected_option_label,
       COALESCE(up.display_name, '-') AS responder_name,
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
    [circularId, pageSize, offset,scoped.institutionId,circularRes.rows[0].campus_id||null]
  );

  return {
    ok:true,tracking,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rowsRes.rows as Array<Record<string, unknown>>
  };
}
