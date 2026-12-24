import {transaction} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import { noticeVisibility } from '../repositories/private-files.js';
import {saveReceipt} from '../repositories/notice-receipts.js';
import { requestedScope } from './tenant-access-service.js';
import { db } from '../db.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';

type NoticeStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type PriorityLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

const VIEW_ANY = ['noticeboard.view', 'noticeboard.manage'];
const MANAGE_ANY = ['noticeboard.manage'];
const NOTICE_CODE_PREFIX = 'NTC-';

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

function normalizeRoleCode(value: unknown): string {
  return cleanText(value).toUpperCase();
}

function normalizeStatus(value: unknown): NoticeStatus | '' {
  const raw = cleanText(value).toUpperCase();
  if (raw === 'DRAFT' || raw === 'PUBLISHED' || raw === 'ARCHIVED') return raw;
  return '';
}

function safeFileExtFromMime(mimeType: string): string {
  if(mimeType==='audio/mpeg')return 'mp3';
  if(mimeType==='video/mp4')return 'mp4';
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('pdf')) return 'pdf';
  return 'bin';
}

function parseDataUrl(raw: string): { mimeType: string; buffer: Buffer } | null {
  const text = cleanText(raw);
  const match = text.match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/);
  if (!match) return null;
  try {
    return {
      mimeType: String(match[1] || 'application/octet-stream').toLowerCase(),
      buffer: Buffer.from(String(match[2] || ''), 'base64')
    };
  } catch (_err) {
    return null;
  }
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, MANAGE_ANY);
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

function institutionManager(access:TenantAccessProfile){
  return access.isCompanyRole || access.roleCodes.some(role=>['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(role));
}

async function lockNotice(client:Client,access:TenantAccessProfile,institution:string,id:string){
  const result=await client.query(`SELECT id FROM circulars
    WHERE id=$1 AND institution_id=$2 AND NOT soft_deleted AND is_active AND circular_code LIKE 'NTC-%'
      AND ((campus_id IS NULL AND $3) OR campus_id=ANY($4::uuid[])) FOR UPDATE`,
    [id,institution,institutionManager(access),access.allowedCampusIds]);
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
  if(!requested&&!institutionManager(access)&&allowedCampusIds.length===1)
    return {ok:true,campusId:allowedCampusIds[0]};
  return {ok:true,campusId:requested};
}

async function addAuditLog(input: {
  institutionId: string;
  noticeId?: string;
  action: string;
  actorProfileId?: string;
  actorRoleCode?: string;
  metaJson?: Record<string, unknown>;
},client:Client): Promise<void> {
  await client.query(
    `INSERT INTO circular_audit_logs
      (institution_id, circular_id, action, actor_profile_id, actor_role_code, meta_json, created_at)
     VALUES ($1::uuid, NULLIF($2,'')::uuid, $3, NULLIF($4,'')::uuid, NULLIF($5,''), $6::jsonb, NOW())`,
    [
      cleanText(input.institutionId),
      cleanText(input.noticeId),
      cleanText(input.action),
      cleanText(input.actorProfileId),
      cleanText(input.actorRoleCode),
      JSON.stringify(input.metaJson || {})
    ]
  );
}

async function replaceAudience(input: {
  noticeId: string;
  targetRoles: string[];
  institutionId: string;
  campusId?: string;
},client:Client): Promise<void> {
  await client.query(`DELETE FROM circular_audience WHERE circular_id = $1::uuid`, [input.noticeId]);
  if (!input.targetRoles.length) {
    await client.query(
      `INSERT INTO circular_audience
        (circular_id, audience_type, campus_id, is_active, created_at)
       VALUES ($1::uuid, 'ALL', NULLIF($2,'')::uuid, TRUE, NOW())`,
      [input.noticeId, cleanText(input.campusId)]
    );
    return;
  }
  for (const roleCode of input.targetRoles) {
    await client.query(
      `INSERT INTO circular_audience
        (circular_id, audience_type, role_code, campus_id, is_active, created_at)
       VALUES ($1::uuid, 'ROLE', $2, NULLIF($3,'')::uuid, TRUE, NOW())`,
      [input.noticeId, roleCode, cleanText(input.campusId)]
    );
  }
}

function noticeBaseWhere(): string[] {
  return [
    'c.soft_deleted = FALSE',
    'c.is_active = TRUE',
    `c.circular_code LIKE '${NOTICE_CODE_PREFIX}%'`
  ];
}

export async function listNoticeLookups(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      canManage: boolean;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      roles: Array<{ roleCode: string; roleName: string }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view notice board' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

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
    institutions: (institutionsRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({ id: cleanText(x.id), name: cleanText(x.name) })),
    campuses: (campusesRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({ id: cleanText(x.id), name: cleanText(x.name) })),
    roles: (rolesRes.rows as Array<{ role_code?: string; role_name?: string }>).map((x) => ({
      roleCode: cleanText(x.role_code),
      roleName: cleanText(x.role_name) || cleanText(x.role_code)
    }))
  };
}

export async function listNotices(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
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
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view notice board' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const campusScoped = resolveCampusScope(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;
  const status = normalizeStatus(input.status);
  const search = cleanText(input.search);

  const where = noticeBaseWhere().concat(['c.institution_id = $1::uuid']);
  const params: unknown[] = [scoped.institutionId];
  where.push(noticeVisibility(resolved.access,params));
  let idx = params.length+1;

  if (canManage(resolved.access) && status) {
    where.push(`c.status = $${idx++}`);
    params.push(status);
  }

  if (campusScoped.campusId) {
    where.push(`(c.campus_id IS NULL OR c.campus_id = $${idx++}::uuid)`);
    params.push(campusScoped.campusId);
  }

  if (search) {
    where.push(`(c.title ILIKE $${idx} OR c.content_text ILIKE $${idx})`);
    params.push(`%${search}%`);
    idx += 1;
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
       c.requires_acknowledgement,c.notice_revision, mine.read_at,mine.acknowledged_at,
       ${canManage(resolved.access)?`(SELECT json_build_object('reads',count(*),'acknowledged',count(n.acknowledged_at))
         FROM notice_receipts n WHERE n.institution_id=c.institution_id AND n.notice_id=c.id
           AND n.revision=c.notice_revision)`:'NULL'} AS engagement,
       c.id::text AS notice_id,
       c.circular_code AS notice_code,
       c.title,
       c.content_text,
       c.priority_level,
       c.status,
       c.institution_id::text AS institution_id,
       c.campus_id::text AS campus_id,
       cp.name AS campus_name,
       COALESCE(up.display_name, '-') AS created_by_name,
       c.created_at,
       c.updated_at,
       c.due_at,
       COALESCE((
         SELECT json_agg(
           json_build_object(
             'attachmentId', caa.id::text,
             'fileName', caa.file_name,
             'fileType', caa.file_type,
             'mimeType', caa.mime_type,
             'fileUrl', caa.file_url,
             'createdAt', caa.created_at
           )
           ORDER BY caa.created_at ASC
         )
         FROM circular_attachments caa
         WHERE caa.circular_id = c.id
       ), '[]'::json) AS attachments,
       (SELECT COUNT(*)::int FROM circular_audience a WHERE a.circular_id = c.id AND a.is_active = TRUE) AS audience_count
     FROM circulars c
     LEFT JOIN campuses cp ON cp.id = c.campus_id
     LEFT JOIN auth_profiles up ON up.id = c.created_by
     LEFT JOIN notice_receipts mine ON mine.institution_id=c.institution_id AND mine.notice_id=c.id
       AND mine.revision=c.notice_revision AND mine.profile_id=$${idx+2}::uuid
     WHERE ${where.join(' AND ')}
     ORDER BY CASE WHEN c.status = 'PUBLISHED' THEN 0 ELSE 1 END, COALESCE(c.updated_at, c.created_at) DESC, c.id DESC
     LIMIT $${idx}
     OFFSET $${idx + 1}`,
    params.concat([pageSize, offset,resolved.access.profileId])
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: (rowsRes.rows as Array<any>).map((row) => ({
      noticeId: cleanText(row.notice_id),
      noticeCode: cleanText(row.notice_code),
      title: cleanText(row.title),
      contentText: cleanText(row.content_text),
      priorityLevel: cleanText(row.priority_level),
      status: cleanText(row.status),
      institutionId: cleanText(row.institution_id),
      campusId: cleanText(row.campus_id),
      campusName: cleanText(row.campus_name),
      createdByName: cleanText(row.created_by_name),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      visibleUntil: row.due_at || null,
      attachments: Array.isArray(row.attachments) ? row.attachments : [],
      audienceCount: Number(row.audience_count || 0),
      revision:row.notice_revision,requiresAcknowledgement:row.requires_acknowledgement,
      readAt:row.read_at,acknowledgedAt:row.acknowledged_at,engagement:row.engagement
    }))
  };
}

export async function recordNoticeReceipt(input:{token:string;institutionId?:string;noticeId:string;revision:string;action:string}){
  const auth=await resolveTenantAccessFromToken({token:input.token,...requestedScope(input)});
  if(!auth.ok)return auth;
  if(!canView(auth.access))return {ok:false as const,error:'Not allowed to view notice board'};
  const scope=resolveInstitutionScope(auth.access,input.institutionId);
  if(!scope.ok)return scope;
  const receipt=await saveReceipt(auth.access,scope.institutionId,input.noticeId,input.revision,input.action==='acknowledge');
  return receipt?{ok:true as const,receipt}:{ok:false as const,error:'Current notice not found. Refresh the board.'};
}

export async function getNoticeDetail(input: {
  token: string;
  institutionId?: string;
  noticeId: string;
}): Promise<
  | {
      ok: true;
      row: Record<string, unknown>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view notice board' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const noticeId = cleanText(input.noticeId);

  const visibilityParams:unknown[]=[noticeId, scoped.institutionId];
  const res = await db.query(
    `SELECT
       c.requires_acknowledgement,
       c.id::text AS notice_id,
       c.circular_code AS notice_code,
       c.title,
       c.content_text,
       c.priority_level,
       c.status,
       c.institution_id::text AS institution_id,
       c.campus_id::text AS campus_id,
       c.created_at,
       c.updated_at,
       c.due_at,
       COALESCE((
         SELECT json_agg(
           json_build_object(
             'attachmentId', caa.id::text,
             'fileName', caa.file_name,
             'fileType', caa.file_type,
             'mimeType', caa.mime_type,
             'fileUrl', caa.file_url,
             'createdAt', caa.created_at
           )
           ORDER BY caa.created_at ASC
         )
         FROM circular_attachments caa
         WHERE caa.circular_id = c.id
       ), '[]'::json) AS attachments,
       COALESCE((
         SELECT json_agg(
           json_build_object(
             'audienceType', a.audience_type,
             'roleCode', a.role_code,
             'profileId', a.profile_id::text,
             'campusId', a.campus_id::text
           )
           ORDER BY a.role_code NULLS LAST
         )
         FROM circular_audience a
         WHERE a.circular_id = c.id
           AND a.is_active = TRUE
       ), '[]'::json) AS audience
     FROM circulars c
     WHERE c.id = $1::uuid
       AND c.institution_id = $2::uuid
       AND c.soft_deleted = FALSE
       AND c.is_active = TRUE
       AND c.circular_code LIKE 'NTC-%'
       AND ${noticeVisibility(resolved.access,visibilityParams)}`,
    visibilityParams
  );
  if (!res.rowCount) return { ok: false, error: 'Notice not found' };
  const row = res.rows[0] as any;
  return {
    ok: true,
    row: {
      noticeId: cleanText(row.notice_id),
      noticeCode: cleanText(row.notice_code),
      title: cleanText(row.title),
      requiresAcknowledgement:row.requires_acknowledgement,
      contentText: cleanText(row.content_text),
      priorityLevel: cleanText(row.priority_level),
      status: cleanText(row.status),
      institutionId: cleanText(row.institution_id),
      campusId: cleanText(row.campus_id),
      visibleUntil: row.due_at || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      attachments: Array.isArray(row.attachments) ? row.attachments : [],
      audience: Array.isArray(row.audience) ? row.audience : []
    }
  };
}

export async function upsertNotice(input: {
  token: string;
  noticeId?: string;
  institutionId?: string;
  campusId?: string;
  title: string;
  contentText?: string;
  priorityLevel?: string;
  visibleUntil?: string;
  requiresAcknowledgement?: boolean;
  targetRoles?: string[];
  status?: string;
}): Promise<{ ok: true; noticeId: string; status: NoticeStatus } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage notice board' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const campusScoped = resolveCampusScope(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;

  const noticeId = cleanText(input.noticeId);
  const title = cleanText(input.title);
  const contentText = cleanText(input.contentText);
  const priorityLevel = (cleanText(input.priorityLevel).toUpperCase() || 'NORMAL') as PriorityLevel;
  const status = (normalizeStatus(input.status) || 'DRAFT') as NoticeStatus;
  const visibleUntil = cleanText(input.visibleUntil);
  const targetRoles = (Array.isArray(input.targetRoles) ? input.targetRoles : [])
    .map((x) => normalizeRoleCode(x))
    .filter(Boolean);

  if (title.length < 3) return { ok: false, error: 'Title is required' };

  if(!campusScoped.campusId&&!institutionManager(resolved.access))
    return {ok:false,error:'Not authorized for institution-wide notices'};
  return transaction(async client=>{
    if (!noticeId) {
      const codeSeedRes = await client.query(
        `SELECT COUNT(*)::int AS total
         FROM circulars
         WHERE institution_id = $1::uuid
           AND soft_deleted = FALSE
           AND circular_code LIKE 'NTC-%'`,
        [scoped.institutionId]
      );
      const code = `${NOTICE_CODE_PREFIX}${String(Number(codeSeedRes.rows[0]?.total || 0) + 1).padStart(5, '0')}`;
      const insertRes = await client.query(
        `INSERT INTO circulars
          (institution_id, campus_id, circular_code, title, content_text, circular_type, priority_level, response_mode, due_at, requires_acknowledgement, requires_response, status, created_by, updated_by, created_at, updated_at)
         VALUES ($1::uuid, NULLIF($2,'')::uuid, $3, $4, $5, 'INFORMATION', $6, 'NONE', NULLIF($7,'')::timestamptz, $10, FALSE, $8, NULLIF($9,'')::uuid, NULLIF($9,'')::uuid, NOW(), NOW())
         RETURNING id::text AS id`,
        [
          scoped.institutionId,
          campusScoped.campusId,
          code,
          title,
          contentText,
          priorityLevel,
          visibleUntil,
          status,
          cleanText(resolved.access.profileId),input.requiresAcknowledgement??false
        ]
      );
      const newId = cleanText(insertRes.rows[0]?.id);
      await replaceAudience({ noticeId: newId, targetRoles, institutionId: scoped.institutionId, campusId: campusScoped.campusId },client);
      await addAuditLog({
        institutionId: scoped.institutionId,
        noticeId: newId,
        action: 'NOTICE_CREATE',
        actorProfileId: cleanText(resolved.access.profileId),
        actorRoleCode: normalizeRoleCode(resolved.access.roleCode),
        metaJson: { status }
      },client);
      return { ok: true as const, noticeId: newId, status };
    }

    if(!await lockNotice(client,resolved.access,scoped.institutionId,noticeId))return {ok:false as const,error:'Notice not found'};

    await client.query(
      `UPDATE circulars
       SET campus_id = NULLIF($2,'')::uuid,
           title = $3,
           content_text = $4,
           circular_type = 'INFORMATION',
           priority_level = $5,
           response_mode = 'NONE',
           due_at = NULLIF($6,'')::timestamptz,
           requires_acknowledgement = COALESCE($9,requires_acknowledgement),
           requires_response = FALSE,
           status = $7,
           updated_by = NULLIF($8,'')::uuid,
           updated_at = NOW()
       WHERE id = $1::uuid AND institution_id=$10::uuid`,
      [
        noticeId,
        campusScoped.campusId,
        title,
        contentText,
        priorityLevel,
        visibleUntil,
        status,
        cleanText(resolved.access.profileId),input.requiresAcknowledgement??null,scoped.institutionId
      ]
    );
    await replaceAudience({ noticeId, targetRoles, institutionId: scoped.institutionId, campusId: campusScoped.campusId },client);
    await addAuditLog({
      institutionId: scoped.institutionId,
      noticeId,
      action: 'NOTICE_UPDATE',
      actorProfileId: cleanText(resolved.access.profileId),
      actorRoleCode: normalizeRoleCode(resolved.access.roleCode),
      metaJson: { status }
    },client);
    return { ok: true as const, noticeId, status };
  });
}

export async function publishNotice(input: {
  token: string;
  institutionId?: string;
  noticeId: string;
}): Promise<{ ok: true; noticeId: string; status: NoticeStatus } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to publish notice board items' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const noticeId = cleanText(input.noticeId);

  return transaction(async client=>{
    if(!await lockNotice(client,resolved.access,scoped.institutionId,noticeId))return {ok:false as const,error:'Notice not found'};
    const res = await client.query(
      `UPDATE circulars
       SET status = 'PUBLISHED',
           updated_by = NULLIF($3,'')::uuid,
           updated_at = NOW()
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND soft_deleted = FALSE
         AND circular_code LIKE 'NTC-%'
       RETURNING id::text AS id`,
      [noticeId, scoped.institutionId, cleanText(resolved.access.profileId)]
    );
    if (!res.rowCount) return { ok: false as const, error: 'Notice not found' };

    await addAuditLog({
      institutionId: scoped.institutionId,
      noticeId,
      action: 'NOTICE_PUBLISH',
      actorProfileId: cleanText(resolved.access.profileId),
      actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
    },client);
    return { ok: true as const, noticeId, status: 'PUBLISHED' as const };
  });
}

export async function archiveNotice(input: {
  token: string;
  institutionId?: string;
  noticeId: string;
}): Promise<{ ok: true; noticeId: string; status: NoticeStatus } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to archive notice board items' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const noticeId = cleanText(input.noticeId);

  return transaction(async client=>{
    if(!await lockNotice(client,resolved.access,scoped.institutionId,noticeId))return {ok:false as const,error:'Notice not found'};
    const res = await client.query(
      `UPDATE circulars
       SET status = 'ARCHIVED',
           updated_by = NULLIF($3,'')::uuid,
           updated_at = NOW()
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND soft_deleted = FALSE
         AND circular_code LIKE 'NTC-%'
       RETURNING id::text AS id`,
      [noticeId, scoped.institutionId, cleanText(resolved.access.profileId)]
    );
    if (!res.rowCount) return { ok: false as const, error: 'Notice not found' };

    await addAuditLog({
      institutionId: scoped.institutionId,
      noticeId,
      action: 'NOTICE_ARCHIVE',
      actorProfileId: cleanText(resolved.access.profileId),
      actorRoleCode: normalizeRoleCode(resolved.access.roleCode)
    },client);
    return { ok: true as const, noticeId, status: 'ARCHIVED' as const };
  });
}

async function persistNoticeAttachment(input: {
  noticeId: string;
  fileName?: string;
  fileUrl?: string;
  fileDataUrl?: string;
  mimeType?: string;
}): Promise<{
  fileUrl: string | null;
  fileName: string;
  mimeType: string | null;
  storageProvider: string | null;
}> {
  const directUrl = cleanText(input.fileUrl);
  if (directUrl) {
    return {
      fileUrl: directUrl,
      fileName: cleanText(input.fileName) || 'attachment',
      mimeType: cleanText(input.mimeType) || null,
      storageProvider: cleanText(input.mimeType) ? 'URL' : null
    };
  }

  const parsed = parseDataUrl(String(input.fileDataUrl || ''));
  if (!parsed) {
    throw new Error('Provide either fileUrl or valid fileDataUrl');
  }
  const mimeType = cleanText(parsed.mimeType).toLowerCase();
  if (!mimeType.startsWith('image/') && !['application/pdf','audio/mpeg','video/mp4'].includes(mimeType)) {
    throw new Error('Use an image, PDF, MP3 or MP4 attachment');
  }
  const maxBytes = 12 * 1024 * 1024;
  if (parsed.buffer.length > maxBytes) {
    throw new Error('Attachment must be <= 12MB');
  }

  const ext = safeFileExtFromMime(mimeType);
  const safeNoticeId = cleanText(input.noticeId).replace(/[^a-zA-Z0-9_-]/g, '') || 'notice';
  const fileName = `${safeNoticeId}-${Date.now()}.${ext}`;
  const relPath = `/${path.posix.join('uploads', 'notice-attachments', fileName)}`;
  const uploadsDir = path.resolve(process.cwd(), 'uploads', 'notice-attachments');
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(path.resolve(uploadsDir, fileName), parsed.buffer);

  return {
    fileUrl: relPath,
    fileName: cleanText(input.fileName) || fileName,
    mimeType,
    storageProvider: 'LOCAL'
  };
}

export async function addNoticeAttachment(input: {
  token: string;
  institutionId?: string;
  noticeId: string;
  fileName: string;
  fileType?: string;
  mimeType?: string;
  fileUrl?: string;
  fileDataUrl?: string;
  storageProvider?: string;
}): Promise<{ ok: true; attachmentId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: cleanText(input.token), ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage notice board' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const noticeId = cleanText(input.noticeId);
  if (!noticeId) return { ok: false, error: 'noticeId is required' };
  const fileName = cleanText(input.fileName);
  if (!fileName) return { ok: false, error: 'fileName is required' };

  return transaction(async client=>{
    if(!await lockNotice(client,resolved.access,scoped.institutionId,noticeId))return {ok:false as const,error:'Notice not found'};
    let persisted: {
      fileUrl: string | null;
      fileName: string;
      mimeType: string | null;
      storageProvider: string | null;
    };
    try {
      persisted = await persistNoticeAttachment({
        noticeId,
        fileName,
        fileUrl: input.fileUrl,
        fileDataUrl: input.fileDataUrl,
        mimeType: input.mimeType
      });
    } catch (err) {
      return { ok: false as const, error: String((err as Error)?.message || 'Unable to save attachment') };
    }

    const out = await client.query(
      `INSERT INTO circular_attachments (
         circular_id,
         file_name,
         file_type,
         mime_type,
         file_url,
         storage_provider,
         created_by,
         created_at
       )
       VALUES (
         $1::uuid,
         $2,
         NULLIF($3, ''),
         NULLIF($4, ''),
         NULLIF($5, ''),
         NULLIF($6, ''),
         NULLIF($7, '')::uuid,
         NOW()
       )
       RETURNING id::text AS id`,
      [
        noticeId,
        persisted.fileName,
        cleanText(input.fileType) || (String(persisted.mimeType || '').includes('pdf') ? 'PDF' : 'IMAGE'),
        persisted.mimeType || '',
        persisted.fileUrl || '',
        cleanText(input.storageProvider) || persisted.storageProvider || '',
        cleanText(resolved.access.profileId)
      ]
    );

    await addAuditLog({
      institutionId: scoped.institutionId,
      noticeId,
      action: 'NOTICE_ATTACHMENT_ADD',
      actorProfileId: cleanText(resolved.access.profileId),
      actorRoleCode: normalizeRoleCode(resolved.access.roleCode),
      metaJson: { fileName: persisted.fileName, mimeType: persisted.mimeType }
    },client);

    return { ok: true as const, attachmentId: cleanText(out.rows[0]?.id) };
  });
}
