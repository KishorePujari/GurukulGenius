import { familyWards } from '../repositories/timetable.js';
import {dailyWork} from './daily-work.js';
import { requestedScope } from './tenant-access-service.js';
import { db } from '../db.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';
import { sendCommunicationMessage } from './notifications-service.js';

type HomeworkStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';

const VIEW_ANY = [
  'homework.view',
  'homework.manage'
];
const MANAGE_ANY = ['homework.manage'];

type ViewerType = 'GENERAL' | 'PARENT' | 'STUDENT';
type LinkedWard = {
  studentId: string;
  fullName: string;
  admissionNumber: string;
};

type HomeworkNotificationContext = {
  homeworkId: string;
  title: string;
  dueAt: string;
  campusId: string;
  courseName: string;
  sectionName: string;
  subjectName: string;
};

function safeFileExtFromMime(mimeType: string): string {
  if(mimeType==='audio/mpeg')return 'mp3';
  if(mimeType==='video/mp4')return 'mp4';
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('msword')) return 'doc';
  if (mime.includes('wordprocessingml')) return 'docx';
  if (mime.includes('spreadsheetml')) return 'xlsx';
  if (mime.includes('excel')) return 'xls';
  if (mime.includes('text/plain')) return 'txt';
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

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizePage(value: unknown): number {
  const n = Number(value || 1);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.trunc(n));
}

function normalizePageSize(value: unknown): number {
  const n = Number(value || 10);
  if (!Number.isFinite(n)) return 10;
  return Math.max(5, Math.min(100, Math.trunc(n)));
}

function normalizeDate(value: unknown): string {
  const text = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function normalizeStatus(value: unknown): HomeworkStatus | '' {
  const text = cleanText(value).toUpperCase();
  if (text === 'DRAFT' || text === 'PUBLISHED' || text === 'CLOSED' || text === 'ARCHIVED') return text;
  return '';
}

function normalizeDifficulty(value: unknown): string {
  const text = cleanText(value).toUpperCase();
  if (text === 'LOW' || text === 'MEDIUM' || text === 'HIGH') return text;
  return 'MEDIUM';
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canCreate(access: TenantAccessProfile): boolean {
  return resolveViewerType(access)==='GENERAL' && hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canEvaluate(access: TenantAccessProfile): boolean {
  return resolveViewerType(access)==='GENERAL' && hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return canCreate(access) || canEvaluate(access);
}

// Use the same visibility predicate for individual records, feeds and aggregates.
function homeworkScope(access:TenantAccessProfile,params:unknown[],write=false):string {
  params.push(access.allowedCampusIds);
  const clauses=['h.campus_id = ANY($'+params.length+'::uuid[])'];
  if(!canManage(access))clauses.push("h.status IN ('PUBLISHED','CLOSED')");
  else {
    params.push(access.profileId);
    const owner='h.assigned_by_profile_id = $'+params.length+'::uuid';
    clauses.push(write&&access.roleCode==='TEACHER'?owner:"(h.status <> 'DRAFT' OR "+owner+")");
  }
  return clauses.join(' AND ');
}

function normalizeRoleSet(access: TenantAccessProfile): Set<string> {
  return new Set((Array.isArray(access.roleCodes) ? access.roleCodes : []).map((x) => cleanText(x).toUpperCase()).filter(Boolean));
}

function resolveViewerType(access: TenantAccessProfile): ViewerType {
  const activeRole = cleanText(access.roleCode).toUpperCase();
  if (activeRole === 'PARENT') return 'PARENT';
  if (activeRole === 'STUDENT') return 'STUDENT';
  const roleSet = normalizeRoleSet(access);
  if (roleSet.size <= 1 && roleSet.has('PARENT')) return 'PARENT';
  if (roleSet.size <= 1 && roleSet.has('STUDENT')) return 'STUDENT';
  return 'GENERAL';
}


async function resolveHomeworkNotificationAudience(input: {
  institutionId: string;
  sectionId: string;
}): Promise<string[]> {
  const out = await db.query(
    `SELECT DISTINCT profile_id
     FROM (
       SELECT ap.id::text AS profile_id
       FROM student_academic_details sad
       JOIN students s
         ON s.id = sad.student_id
        AND s.institution_id = $1::uuid
        AND s.is_active = TRUE
        AND s.soft_deleted = FALSE
       JOIN auth_accounts aa
         ON (aa.mobile = s.student_mobile OR s.import_mobile_lookup=contact_index(aa.mobile))
        AND aa.is_active = TRUE
       JOIN auth_profiles ap
         ON ap.account_id = aa.id
        AND ap.institution_id = $1::uuid
        AND ap.profile_type = 'STUDENT'
        AND ap.is_active = TRUE
       WHERE sad.institution_id = $1::uuid
         AND sad.is_active = TRUE
         AND sad.is_current = TRUE
         AND sad.campus_course_section_id = $2::uuid

       UNION

       SELECT ap.id::text AS profile_id
       FROM student_academic_details sad
       JOIN students s
         ON s.id = sad.student_id
        AND s.institution_id = $1::uuid
        AND s.is_active = TRUE
        AND s.soft_deleted = FALSE
       JOIN student_parents sp
         ON sp.student_id = s.id
        AND (COALESCE(sp.mobile_number, '') <> '' OR sp.mobile_lookup IS NOT NULL)
       JOIN auth_accounts aa
         ON (aa.mobile = sp.mobile_number OR sp.mobile_lookup = contact_index(aa.mobile))
        AND aa.is_active = TRUE
       JOIN auth_profiles ap
         ON ap.account_id = aa.id
        AND ap.institution_id = $1::uuid
        AND ap.profile_type = 'PARENT'
        AND (ap.campus_id IS NULL OR ap.campus_id=s.campus_id)
        AND NOT aa.is_locked
        AND EXISTS (SELECT FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id
          WHERE pr.profile_id=ap.id AND pr.is_active AND r.is_active AND r.role_code='PARENT')
        AND ap.is_active = TRUE
       WHERE sad.institution_id = $1::uuid
         AND sad.is_active = TRUE
         AND sad.is_current = TRUE
         AND sad.campus_course_section_id = $2::uuid
     ) audience
     WHERE COALESCE(profile_id, '') <> ''`,
    [cleanText(input.institutionId), cleanText(input.sectionId)]
  );
  return Array.from(
    new Set(
      (out.rows as Array<{ profile_id?: string }>)
        .map((row) => cleanText(row.profile_id))
        .filter(Boolean)
    )
  );
}

async function getHomeworkNotificationContext(input: {
  homeworkId: string;
  institutionId: string;
}): Promise<HomeworkNotificationContext | null> {
  const out = await db.query(
    `SELECT
       h.id::text AS homework_id,
       h.title,
       h.due_at::text AS due_at,
       h.campus_id::text AS campus_id,
       COALESCE(ic.course_name, '-') AS course_name,
       COALESCE(cs.section_name, '-') AS section_name,
       COALESCE(subj.subject_name, '') AS subject_name
     FROM homework h
     LEFT JOIN institution_courses ic ON ic.id = h.course_id
     LEFT JOIN campus_course_sections cs ON cs.id = h.section_id
     LEFT JOIN institution_subjects subj ON subj.id = h.subject_id
     WHERE h.id = $1::uuid
       AND h.institution_id = $2::uuid
       AND h.is_active = TRUE
     LIMIT 1`,
    [cleanText(input.homeworkId), cleanText(input.institutionId)]
  );
  const row = out.rows[0] as
    | {
        homework_id?: string;
        title?: string;
        due_at?: string;
        campus_id?: string;
        course_name?: string;
        section_name?: string;
        subject_name?: string;
      }
    | undefined;
  if (!row?.homework_id) return null;
  return {
    homeworkId: cleanText(row.homework_id),
    title: cleanText(row.title),
    dueAt: cleanText(row.due_at),
    campusId: cleanText(row.campus_id),
    courseName: cleanText(row.course_name) || '-',
    sectionName: cleanText(row.section_name) || '-',
    subjectName: cleanText(row.subject_name)
  };
}

async function notifyHomeworkPublished(input: {
  token: string;
  institutionId: string;
  sectionId: string;
  homeworkId: string;
}): Promise<void> {
  const [profileIds, context] = await Promise.all([
    resolveHomeworkNotificationAudience({
      institutionId: input.institutionId,
      sectionId: input.sectionId
    }),
    getHomeworkNotificationContext({
      homeworkId: input.homeworkId,
      institutionId: input.institutionId
    })
  ]);

  if (!context || !profileIds.length) return;

  const subjectLabel = context.subjectName || 'Homework';
  const classSectionLabel = `${context.courseName} ${context.sectionName}`.trim();
  const dueDateLabel = context.dueAt
    ? new Date(context.dueAt).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
    : '';

  const title = context.subjectName
    ? `${context.subjectName} Homework Posted`
    : `Homework Posted: ${context.title || 'New Assignment'}`;
  const body = [
    `${subjectLabel} homework posted for ${classSectionLabel}.`,
    dueDateLabel ? `Due: ${dueDateLabel}.` : '',
    context.title ? `Title: ${context.title}.` : ''
  ]
    .filter(Boolean)
    .join(' ');

  await sendCommunicationMessage({
    token: cleanText(input.token),
    title,
    body,
    threadType: 'HOMEWORK',
    messageType: 'HOMEWORK',
    priority: 'NORMAL',
    campusId: context.campusId || undefined,
    targetProfileIds: profileIds,
    notificationCode: 'HOMEWORK_POSTED',
    metaJson: {
      homeworkId: context.homeworkId,
      page: './homework_detail.html',
      deepLink: `homework_detail.html?id=${encodeURIComponent(context.homeworkId)}`,
      sectionId: cleanText(input.sectionId),
      dueAt: context.dueAt
    }
  }, 'publication', input.institutionId);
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

function resolveScopedCampusId(
  access: TenantAccessProfile,
  requestedCampusId?: string
): { ok: true; campusId: string } | { ok: false; error: string } {
  const allowed = Array.isArray(access.allowedCampusIds)
    ? access.allowedCampusIds.map((x) => cleanText(x)).filter(Boolean)
    : [];
  const allowedSet = new Set(allowed);
  const scopedCampusId = cleanText(access.campusId);
  const requested = cleanText(requestedCampusId);
  if (requested) {
    if (allowedSet.size && !allowedSet.has(requested)) {
      return { ok: false, error: 'Not authorized for campus' };
    }
    if (!allowedSet.size && scopedCampusId && !access.isCompanyRole && requested !== scopedCampusId) {
      return { ok: false, error: 'Not authorized for campus' };
    }
    return { ok: true, campusId: requested };
  }
  if (allowed.length === 1) return { ok: true, campusId: allowed[0] };
  if (!allowed.length && scopedCampusId) return { ok: true, campusId: scopedCampusId };
  if (!access.isCompanyRole && !access.isInstitutionAdminRole && !allowed.length) {
    return { ok: false, error: 'Not authorized for campus' };
  }
  return { ok: true, campusId: '' };
}

export async function listHomeworkLookups(input: {
  token: string;
  wardsOnly?:boolean;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  academicYearId?: string;
}): Promise<
  | {
      ok: true;
      canCreate: boolean;
      canEvaluate: boolean;
      canManage: boolean;
      viewerType: ViewerType;
      institutionId: string;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      courses: Array<{ id: string; name: string }>;
      academicYears: Array<{ id: string; name: string; isCurrent: boolean }>;
      sections: Array<{ id: string; name: string; campusId: string; courseId: string; academicYearId: string }>;
      subjects: Array<{ id: string; name: string }>;
      wards: LinkedWard[];
      periods?: Awaited<ReturnType<typeof dailyWork>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view homework' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const campusScoped = resolveScopedCampusId(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;
  const campusId = campusScoped.campusId;
  const allowedCampusIds = (resolved.access.allowedCampusIds || []).map((x) => cleanText(x)).filter(Boolean);
  const courseId = cleanText(input.courseId);
  const academicYearId = cleanText(input.academicYearId);
  const viewerType = resolveViewerType(resolved.access);
  const scopedToWards = viewerType !== 'GENERAL';
  const wards = scopedToWards
    ? await familyWards(scoped.institutionId, resolved.access)
    : [];

  if (input.wardsOnly) return {
    ok:true,canCreate:canCreate(resolved.access),canEvaluate:canEvaluate(resolved.access),
    canManage:canManage(resolved.access),viewerType,institutionId:scoped.institutionId,
    institutions:[],campuses:[],courses:[],academicYears:[],sections:[],subjects:[],wards
  };
  const institutionsPromise = resolved.access.isCompanyRole
    ? db.query(`SELECT id::text AS id, name FROM institutions WHERE is_active = TRUE ORDER BY name ASC`)
    : db.query(`SELECT id::text AS id, name FROM institutions WHERE id = $1::uuid AND is_active = TRUE`, [scoped.institutionId]);

  const [institutionsRes, campusesRes, coursesRes, yearsRes, sectionsRes, subjectsRes] = await Promise.all([
    institutionsPromise,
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
      `SELECT ic.id::text AS id, ic.course_name
       FROM institution_courses ic
       WHERE ic.institution_id = $1::uuid
         AND ic.is_active = TRUE
         AND (
           $2::uuid IS NULL
           OR EXISTS (
             SELECT 1
             FROM campus_course_offerings cco
             WHERE cco.institution_id = ic.institution_id
               AND cco.course_id = ic.id
               AND cco.is_active = TRUE
               AND cco.campus_id = $2::uuid
           )
         )
       ORDER BY ic.course_name ASC`,
      [scoped.institutionId, campusId || null]
    ),
    db.query(
      `SELECT id::text AS id, display_name, is_current
       FROM institution_academic_years
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY is_current DESC, COALESCE(start_date, DATE '1900-01-01') DESC`,
      [scoped.institutionId]
    ),
    db.query(
      `SELECT
         cs.id::text AS id,
         cs.section_name,
         cco.campus_id::text AS campus_id,
         cco.course_id::text AS course_id,
         cco.academic_year_id::text AS academic_year_id
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       WHERE cco.institution_id = $1::uuid
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
         AND ($2::uuid IS NULL OR cco.campus_id = $2::uuid)
         AND ($3::uuid IS NULL OR cco.course_id = $3::uuid)
         AND ($4::uuid IS NULL OR cco.academic_year_id = $4::uuid)
         AND cco.campus_id = ANY($5::uuid[])
       ORDER BY cs.section_name ASC`,
      [scoped.institutionId, campusId || null, courseId || null, academicYearId || null,allowedCampusIds]
    ),
    db.query(
      `SELECT id::text AS id, subject_name
       FROM institution_subjects
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY sort_order ASC, LOWER(subject_name) ASC`,
      [scoped.institutionId]
    )
  ]);

  return {
    ok: true,
    canCreate: canCreate(resolved.access),
    periods: canCreate(resolved.access)?await dailyWork(db,resolved.access,scoped.institutionId,campusId):[],
    canEvaluate: canEvaluate(resolved.access),
    canManage: canManage(resolved.access),
    viewerType,
    institutionId: scoped.institutionId,
    institutions: (institutionsRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    campuses: (campusesRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    courses: (coursesRes.rows as Array<{ id?: string; course_name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.course_name || '')
    })),
    academicYears: (yearsRes.rows as Array<{ id?: string; display_name?: string; is_current?: boolean }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.display_name || ''),
      isCurrent: Boolean(x.is_current)
    })),
    sections: (
      sectionsRes.rows as Array<{
        id?: string;
        section_name?: string;
        campus_id?: string;
        course_id?: string;
        academic_year_id?: string;
      }>
    ).map((x) => ({
      id: String(x.id || ''),
      name: String(x.section_name || ''),
      campusId: String(x.campus_id || ''),
      courseId: String(x.course_id || ''),
      academicYearId: String(x.academic_year_id || '')
    })),
    subjects: (subjectsRes.rows as Array<{ id?: string; subject_name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.subject_name || '')
    })),
    wards
  };
}

export async function listHomework(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  sectionId?: string;
  subjectId?: string;
  studentId?: string;
  status?: string;
  dueFrom?: string;
  dueTo?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      canCreate: boolean;
      canEvaluate: boolean;
      canManage: boolean;
      viewerType: ViewerType;
      scopedToWards: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<{
        homeworkId: string;
        institutionId: string;
        campusId: string;
        courseId: string;
        sectionId: string;
        subjectId: string;
        sectionName: string;
        courseName: string;
        subjectName: string;
        title: string;
        description: string;
        contentLanguageCode: string;
        secondaryLanguageCode: string;
        assignmentType: string;
        difficultyLevel: string;
        dueAt: string;
        status: string;
        allowResubmission: boolean;
        estimatedTimeMinutes: number;
        maxMarks: number | null;
        assignedBy: string;
        assignedAt: string;
        submissionCount: number;
        evaluatedCount: number;
        applicableWards: number;
        submittedWards: number;
        evaluatedWards: number;
      }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view homework' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const search = cleanText(input.search).toLowerCase();
  const status = normalizeStatus(input.status);
  const dueFrom = normalizeDate(input.dueFrom);
  const dueTo = normalizeDate(input.dueTo);
  const viewerType = resolveViewerType(resolved.access);
  const scopedToWards = viewerType !== 'GENERAL';
  const linkedWards = scopedToWards
    ? await familyWards(scoped.institutionId, resolved.access)
    : [];
  const linkedStudentIds = linkedWards.map((x) => x.studentId);
  const requestedStudentId = cleanText(input.studentId);
  let scopedStudentIds = linkedStudentIds;
  if (scopedToWards && requestedStudentId) {
    if (!linkedStudentIds.includes(requestedStudentId)) return { ok: false, error: 'Not allowed to access selected ward' };
    scopedStudentIds = [requestedStudentId];
  }

  const params: unknown[] = [scoped.institutionId];
  const where: string[] = ['h.institution_id = $1::uuid', 'h.is_active = TRUE'];

  let scopedStudentIdsParamIndex = 0;
  if (scopedToWards) {
    if (!scopedStudentIds.length) {
      return {
        ok: true,
        canCreate: false,
        canEvaluate: false,
        canManage: false,
        viewerType,
        scopedToWards: true,
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        rows: []
      };
    }
    params.push(scopedStudentIds);
    scopedStudentIdsParamIndex = params.length;
    where.push(`h.status IN ('PUBLISHED', 'CLOSED')`);
    where.push(
      `EXISTS (
         SELECT 1
         FROM student_academic_details sad
         WHERE sad.student_id = ANY($${scopedStudentIdsParamIndex}::uuid[])
           AND sad.institution_id = h.institution_id
           AND sad.is_active = TRUE
           AND sad.is_current = TRUE
           AND sad.course_id = h.course_id
           AND sad.campus_course_section_id = h.section_id
       )`
    );
  }

  const campusScoped = resolveScopedCampusId(resolved.access, input.campusId);
  if (!campusScoped.ok) return campusScoped;
  const campusId = campusScoped.campusId;
  where.push(homeworkScope(resolved.access,params));
  if (campusId) {
    params.push(campusId);
    where.push(`h.campus_id = $${params.length}::uuid`);
  }

  const courseId = cleanText(input.courseId);
  if (courseId) {
    params.push(courseId);
    where.push(`h.course_id = $${params.length}::uuid`);
  }

  const sectionId = cleanText(input.sectionId);
  if (sectionId) {
    params.push(sectionId);
    where.push(`h.section_id = $${params.length}::uuid`);
  }

  const subjectId = cleanText(input.subjectId);
  if (subjectId) {
    params.push(subjectId);
    where.push(`h.subject_id = $${params.length}::uuid`);
  }

  if (status) {
    params.push(status);
    where.push(`h.status = $${params.length}`);
  }
  if (dueFrom) {
    params.push(dueFrom);
    where.push(`h.due_at::date >= $${params.length}::date`);
  }
  if (dueTo) {
    params.push(dueTo);
    where.push(`h.due_at::date <= $${params.length}::date`);
  }
  if (search) {
    params.push(`%${search}%`);
    where.push(`LOWER(COALESCE(h.title, '') || ' ' || COALESCE(h.description, '')) LIKE $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countOut = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM homework h
     ${whereSql}`,
    params
  );
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  params.push(pageSize);
  params.push((safePage - 1) * pageSize);

  const wardStatsSql = scopedToWards
    ? `LEFT JOIN LATERAL (
         SELECT
           COUNT(DISTINCT sad.student_id)::int AS applicable_wards,
           COUNT(DISTINCT hs.student_id)::int AS submitted_wards,
           COUNT(DISTINCT hs.student_id) FILTER (WHERE hs.status = 'EVALUATED')::int AS evaluated_wards
         FROM student_academic_details sad
         LEFT JOIN homework_submissions hs
           ON hs.homework_id = h.id
          AND hs.student_id = sad.student_id
          AND hs.is_active = TRUE
         WHERE sad.student_id = ANY($${scopedStudentIdsParamIndex}::uuid[])
           AND sad.institution_id = h.institution_id
           AND sad.is_active = TRUE
           AND sad.is_current = TRUE
           AND sad.course_id = h.course_id
           AND sad.campus_course_section_id = h.section_id
       ) ward_sub ON TRUE`
    : `LEFT JOIN LATERAL (
         SELECT
           0::int AS applicable_wards,
           0::int AS submitted_wards,
           0::int AS evaluated_wards
       ) ward_sub ON TRUE`;

  const out = await db.query(
    `SELECT
       h.id::text AS homework_id,
       h.institution_id::text AS institution_id,
       h.campus_id::text AS campus_id,
       h.course_id::text AS course_id,
       h.section_id::text AS section_id,
       h.subject_id::text AS subject_id,
       COALESCE(cs.section_name, '-') AS section_name,
       COALESCE(c.course_name, '-') AS course_name,
       COALESCE(s.subject_name, '-') AS subject_name,
       h.title,
       h.description,
       h.content_language_code,
       h.secondary_language_code,
       h.assignment_type,
       h.difficulty_level,
       h.due_at::text AS due_at,
       h.status,
       h.allow_resubmission,
       h.estimated_time_minutes,
       h.max_marks,
       COALESCE(ap.display_name, a.mobile, '') AS assigned_by,
       h.assigned_at::text AS assigned_at,
       COALESCE(sub.submission_count, 0)::int AS submission_count,
       COALESCE(sub.evaluated_count, 0)::int AS evaluated_count,
       COALESCE(ward_sub.applicable_wards, 0)::int AS applicable_wards,
       COALESCE(ward_sub.submitted_wards, 0)::int AS submitted_wards,
       COALESCE(ward_sub.evaluated_wards, 0)::int AS evaluated_wards
     FROM homework h
     LEFT JOIN campus_course_sections cs
       ON cs.id = h.section_id
     LEFT JOIN institution_courses c
       ON c.id = h.course_id
     LEFT JOIN institution_subjects s
       ON s.id = h.subject_id
     LEFT JOIN auth_accounts a
       ON a.id = h.assigned_by_account_id
     LEFT JOIN auth_profiles ap
       ON ap.id = h.assigned_by_profile_id
     LEFT JOIN (
       SELECT
         hs.homework_id,
         COUNT(*)::int AS submission_count,
         COUNT(*) FILTER (WHERE hs.status = 'EVALUATED')::int AS evaluated_count
       FROM homework_submissions hs
       WHERE hs.is_active = TRUE
         ${scopedToWards?'AND hs.student_id = ANY($'+scopedStudentIdsParamIndex+'::uuid[])':''}
       GROUP BY hs.homework_id
     ) sub ON sub.homework_id = h.id
     ${wardStatsSql}
     ${whereSql}
     ORDER BY h.due_at DESC, h.created_at DESC, h.id DESC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );

  const rows = (out.rows as Array<Record<string, unknown>>).map((row) => ({
    homeworkId: String(row.homework_id || ''),
    institutionId: String(row.institution_id || ''),
    campusId: String(row.campus_id || ''),
    courseId: String(row.course_id || ''),
    sectionId: String(row.section_id || ''),
    subjectId: String(row.subject_id || ''),
    sectionName: String(row.section_name || ''),
    courseName: String(row.course_name || ''),
    subjectName: String(row.subject_name || ''),
    title: String(row.title || ''),
    description: String(row.description || ''),
    contentLanguageCode: String(row.content_language_code || 'en-IN'),
    secondaryLanguageCode: String(row.secondary_language_code || ''),
    assignmentType: String(row.assignment_type || 'WRITTEN'),
    difficultyLevel: String(row.difficulty_level || 'MEDIUM'),
    dueAt: String(row.due_at || ''),
    status: String(row.status || 'DRAFT'),
    allowResubmission: Boolean(row.allow_resubmission),
    estimatedTimeMinutes: Number(row.estimated_time_minutes || 0),
    maxMarks: row.max_marks == null ? null : Number(row.max_marks),
    assignedBy: String(row.assigned_by || ''),
    assignedAt: String(row.assigned_at || ''),
    submissionCount: Number(row.submission_count || 0),
    evaluatedCount: Number(row.evaluated_count || 0),
    applicableWards: Number(row.applicable_wards || 0),
    submittedWards: Number(row.submitted_wards || 0),
    evaluatedWards: Number(row.evaluated_wards || 0)
  }));

  return {
    ok: true,
    canCreate: canCreate(resolved.access),
    canEvaluate: canEvaluate(resolved.access),
    canManage: canManage(resolved.access),
    viewerType,
    scopedToWards,
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows
  };
}

export async function upsertHomework(input: {
  token: string;
  homeworkId?: string;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  sectionId?: string;
  subjectId?: string;
  academicYearId?: string;
  title: string;
  description?: string;
  contentLanguageCode?: string;
  secondaryLanguageCode?: string | null;
  assignmentType?: string;
  difficultyLevel?: string;
  estimatedTimeMinutes?: number;
  maxMarks?: number | null;
  dueAt: string;
  allowResubmission?: boolean;
  status?: string;
}): Promise<{ ok: true; homeworkId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canCreate(resolved.access)) return { ok: false, error: 'Not allowed to create/modify homework' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const homeworkId = cleanText(input.homeworkId);
  const requestedCampus = cleanText(input.campusId);
  const courseId = cleanText(input.courseId);
  const sectionId = cleanText(input.sectionId);
  const subjectId = cleanText(input.subjectId);
  const academicYearId = cleanText(input.academicYearId);
  const title = cleanText(input.title);
  const description = cleanText(input.description);
  const contentLanguageCode = cleanText(input.contentLanguageCode) || 'en-IN';
  const secondaryLanguageCode = cleanText(input.secondaryLanguageCode || '');
  const assignmentType = cleanText(input.assignmentType).toUpperCase() || 'WRITTEN';
  const difficultyLevel = normalizeDifficulty(input.difficultyLevel);
  const dueAt = cleanText(input.dueAt);
  const status = normalizeStatus(input.status) || 'PUBLISHED';
  const estimated = Number(input.estimatedTimeMinutes || 0);
  const maxMarks = input.maxMarks == null ? null : Number(input.maxMarks);

  if (!title) return { ok: false, error: 'title is required' };
  if (!sectionId) return { ok: false, error: 'sectionId is required' };
  if (!courseId) return { ok: false, error: 'courseId is required' };
  if (!dueAt) return { ok: false, error: 'dueAt is required' };
  if (!/^\d{4}-\d{2}-\d{2}T/.test(dueAt) && !/^\d{4}-\d{2}-\d{2}$/.test(dueAt)) {
    return { ok: false, error: 'dueAt must be a valid date/datetime' };
  }
  if (!Number.isFinite(estimated) || estimated < 0 || estimated > 1440) {
    return { ok: false, error: 'estimatedTimeMinutes must be between 0 and 1440' };
  }
  if (maxMarks != null && (!Number.isFinite(maxMarks) || maxMarks < 0 || maxMarks > 1000)) {
    return { ok: false, error: 'maxMarks must be between 0 and 1000' };
  }

  const destination=await db.query(`SELECT o.campus_id FROM campus_course_sections cs
    JOIN campus_course_offerings o ON o.id=cs.campus_course_offering_id AND cs.campus_id=o.campus_id
    WHERE cs.id=$1 AND o.institution_id=$2 AND o.course_id=$3 AND cs.course_id=o.course_id
      AND o.campus_id=ANY($4::uuid[]) AND o.is_active AND cs.is_active
      AND ($5::uuid IS NULL OR o.campus_id=$5)
      AND ($6::uuid IS NULL OR o.academic_year_id=$6)
      AND ($7::uuid IS NULL OR EXISTS(SELECT FROM institution_subjects sub
        WHERE sub.id=$7 AND sub.institution_id=o.institution_id AND sub.is_active))`,
    [sectionId,scoped.institutionId,courseId,resolved.access.allowedCampusIds,requestedCampus||null,academicYearId||null,subjectId||null]);
  const campusId=destination.rows[0]?.campus_id;
  if(!campusId)return {ok:false,error:'Not allowed to assign homework to this class'};
  if (homeworkId) {
    const currentParams:unknown[]=[homeworkId,scoped.institutionId];
    const currentOut = await db.query(
      `SELECT id::text AS id, COALESCE(status, 'DRAFT') AS status
       FROM homework h
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND ${homeworkScope(resolved.access,currentParams,true)}
         AND is_active = TRUE
       LIMIT 1`,
      currentParams
    );
    const currentRow = currentOut.rows[0] as { id?: string; status?: string } | undefined;
    if (!currentRow?.id) return { ok: false, error: 'Not allowed to modify homework' };

    const guard:unknown[]=Array(18);
    const updated = await db.query(
      `UPDATE homework h
       SET campus_id = $2::uuid,
           course_id = $3::uuid,
           section_id = $4::uuid,
           subject_id = NULLIF($5, '')::uuid,
           academic_year_id = NULLIF($6, '')::uuid,
           title = $7,
           description = $8,
           content_language_code = $9,
           secondary_language_code = NULLIF($10, ''),
           assignment_type = $11,
           difficulty_level = $12,
           estimated_time_minutes = $13,
           max_marks = $14,
           due_at = $15::timestamptz,
           allow_resubmission = $16,
           status = $17,
           updated_at = NOW()
       WHERE id = $1::uuid
         AND institution_id = $18::uuid
         AND ${homeworkScope(resolved.access,guard,true)}
         AND is_active = TRUE
       RETURNING id::text AS id`,
      [
        homeworkId,
        campusId || null,
        courseId,
        sectionId,
        subjectId,
        academicYearId,
        title,
        description || null,
        contentLanguageCode,
        secondaryLanguageCode,
        assignmentType,
        difficultyLevel,
        Math.trunc(estimated),
        maxMarks,
        dueAt,
        input.allowResubmission == null ? false : Boolean(input.allowResubmission),
        status,
        scoped.institutionId,...guard.slice(18)
      ]
    );
    const row = updated.rows[0] as { id?: string } | undefined;
    if (!row?.id) return { ok: false, error: 'Homework not found' };
    if (cleanText(currentRow.status).toUpperCase() !== 'PUBLISHED' && status === 'PUBLISHED') {
      await notifyHomeworkPublished({
        token: input.token,
        institutionId: scoped.institutionId,
        sectionId,
        homeworkId: String(row.id)
      });
    }
    return { ok: true, homeworkId: String(row.id) };
  }

  const created = await db.query(
    `INSERT INTO homework (
       institution_id, campus_id, course_id, section_id, subject_id, academic_year_id,
       title, description, content_language_code, secondary_language_code, assignment_type, difficulty_level, estimated_time_minutes, max_marks,
       assigned_by_account_id, assigned_by_profile_id, assigned_at, due_at, allow_resubmission, status,
       is_active, created_at, updated_at
     )
     VALUES (
       $1::uuid, $2::uuid, $3::uuid, $4::uuid, NULLIF($5, '')::uuid, NULLIF($6, '')::uuid,
       $7, $8, $9, NULLIF($10, ''), $11, $12, $13, $14,
       $15::uuid, $16::uuid, NOW(), $17::timestamptz, $18, $19, TRUE, NOW(), NOW()
     )
     RETURNING id::text AS id`,
    [
      scoped.institutionId,
      campusId || null,
      courseId,
      sectionId,
      subjectId,
      academicYearId,
      title,
      description || null,
      contentLanguageCode,
      secondaryLanguageCode,
      assignmentType,
      difficultyLevel,
      Math.trunc(estimated),
      maxMarks,
      resolved.access.accountId,
      cleanText(resolved.access.profileId) || null,
      dueAt,
      input.allowResubmission == null ? false : Boolean(input.allowResubmission),
      status
    ]
  );
  const createdHomeworkId = String(((created.rows[0] as { id?: string } | undefined) || {}).id || '');
  if (createdHomeworkId && status === 'PUBLISHED') {
    await notifyHomeworkPublished({
      token: input.token,
      institutionId: scoped.institutionId,
      sectionId,
      homeworkId: createdHomeworkId
    });
  }
  return { ok: true, homeworkId: createdHomeworkId };
}

export async function getHomeworkDetail(input: {
  token: string;
  institutionId?: string;
  homeworkId: string;
}): Promise<
  | {
      ok: true;
      canCreate: boolean;
      canEvaluate: boolean;
      canManage: boolean;
      viewerType: ViewerType;
      scopedToWards: boolean;
      homework: Record<string, unknown>;
      attachments: Array<Record<string, unknown>>;
      submissions: Array<Record<string, unknown>>;
      readSummary: Record<string, unknown>;
      readLog: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view homework' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const viewerType = resolveViewerType(resolved.access);
  const scopedToWards = viewerType !== 'GENERAL';
  const linkedWards = scopedToWards
    ? await familyWards(scoped.institutionId, resolved.access)
    : [];
  const linkedStudentIds = linkedWards.map((x) => x.studentId);
  if (scopedToWards && !linkedStudentIds.length) return { ok: false, error: 'No linked ward found for this account' };

  const homeworkId = cleanText(input.homeworkId);
  if (!homeworkId) return { ok: false, error: 'homeworkId is required' };

  const detailParams:unknown[]=[homeworkId,scoped.institutionId];
  const headOut = await db.query(
    `SELECT
       h.id::text AS homework_id,
       h.institution_id::text AS institution_id,
       h.campus_id::text AS campus_id,
       h.course_id::text AS course_id,
       h.section_id::text AS section_id,
       h.subject_id::text AS subject_id,
       h.academic_year_id::text AS academic_year_id,
       COALESCE(ca.name, '-') AS campus_name,
       COALESCE(ic.course_name, '-') AS course_name,
       COALESCE(cs.section_name, '-') AS section_name,
       COALESCE(subj.subject_name, '-') AS subject_name,
       COALESCE(ay.display_name, '-') AS academic_year_name,
       h.title,
       h.description,
       h.content_language_code,
       h.secondary_language_code,
       h.assignment_type,
       h.difficulty_level,
       h.estimated_time_minutes,
       h.max_marks,
       h.due_at::text AS due_at,
       h.assigned_at::text AS assigned_at,
       h.status,
       h.allow_resubmission,
       COALESCE(ap.display_name, a.mobile, '') AS assigned_by
     FROM homework h
     LEFT JOIN campuses ca ON ca.id = h.campus_id
     LEFT JOIN institution_courses ic ON ic.id = h.course_id
     LEFT JOIN campus_course_sections cs ON cs.id = h.section_id
     LEFT JOIN institution_subjects subj ON subj.id = h.subject_id
     LEFT JOIN institution_academic_years ay ON ay.id = h.academic_year_id
     LEFT JOIN auth_accounts a ON a.id = h.assigned_by_account_id
     LEFT JOIN auth_profiles ap ON ap.id = h.assigned_by_profile_id
     WHERE h.id = $1::uuid
       AND h.institution_id = $2::uuid
       AND ${homeworkScope(resolved.access,detailParams)}
       AND h.is_active = TRUE
     LIMIT 1`,
    detailParams
  );
  const row = headOut.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { ok: false, error: 'Not allowed to view this homework' };
  if (scopedToWards) {
    const rowStatus = cleanText(row.status).toUpperCase();
    if (rowStatus !== 'PUBLISHED' && rowStatus !== 'CLOSED') return { ok: false, error: 'Not allowed to view this homework' };
    const accessCheck = await db.query(
      `SELECT 1
       FROM student_academic_details sad
       WHERE sad.institution_id = $1::uuid
         AND sad.is_active = TRUE
         AND sad.is_current = TRUE
         AND sad.student_id = ANY($2::uuid[])
         AND sad.course_id = $3::uuid
         AND sad.campus_course_section_id = $4::uuid
       LIMIT 1`,
      [scoped.institutionId, linkedStudentIds, String(row.course_id || ''), String(row.section_id || '')]
    );
    if (!accessCheck.rowCount) return { ok: false, error: 'Not allowed to view this homework' };
  }

  const [attachmentsOut, submissionsOut] = await Promise.all([
    db.query(
      `SELECT
         id::text AS attachment_id,
         file_key,
         file_name,
         mime_type,
         file_size_bytes,
         checksum_sha256,
         storage_provider,
         bucket_name,
         version_id,
         file_url,
         file_type,
         created_at::text AS created_at
       FROM homework_attachments
       WHERE homework_id = $1::uuid
         AND is_active = TRUE
       ORDER BY created_at DESC`,
      [homeworkId]
    ),
    db.query(
      `SELECT
         hs.id::text AS submission_id,
         hs.student_id::text AS student_id,
         COALESCE(s.full_name, '-') AS student_name,
         COALESCE(s.admission_number, '-') AS admission_number,
         hs.submission_type,
         hs.submission_file_name,
         hs.submission_mime_type,
         hs.submission_file_size_bytes,
         hs.submission_file_key,
         hs.submission_file_url,
         hs.text_answer,
         hs.submitted_at::text AS submitted_at,
         hs.is_late,
         hs.attempt_number,
         hs.status,
         he.marks_obtained,
         he.feedback_text,
         he.evaluated_at::text AS evaluated_at
       FROM homework_submissions hs
       LEFT JOIN students s ON s.id = hs.student_id
       LEFT JOIN LATERAL (
         SELECT
           e.marks_obtained,
           e.feedback_text,
           e.evaluated_at
         FROM homework_evaluations e
         WHERE e.submission_id = hs.id
           AND e.is_active = TRUE
         ORDER BY e.evaluated_at DESC
         LIMIT 1
       ) he ON TRUE
       WHERE hs.homework_id = $1::uuid
         AND hs.is_active = TRUE
         AND ($2::boolean = FALSE OR hs.student_id = ANY($3::uuid[]))
       ORDER BY hs.submitted_at DESC
       LIMIT 300`,
      [homeworkId, scopedToWards, linkedStudentIds]
    )
  ]);

  await db.query(
    `INSERT INTO homework_read_log (
       homework_id, account_id, read_at
     )
     VALUES ($1::uuid, $2::uuid, NOW())
     ON CONFLICT (homework_id, account_id)
     DO UPDATE SET read_at = NOW()`,
    [homeworkId, resolved.access.accountId]
  );

  await db.query(
    `UPDATE communication_inbox i SET unread_count=0,is_unread=false,last_read_at=now(),updated_at=now()
     FROM communication_threads t WHERE t.id=i.thread_id AND i.institution_id=$1 AND t.institution_id=$1
       AND i.profile_id=$2 AND i.is_unread AND t.thread_type='HOMEWORK' AND t.meta_json->>'homeworkId'=$3`,
    [scoped.institutionId,resolved.access.profileId,homeworkId]
  );

  const [assignedOut, readSummaryOut, readLogOut] = await Promise.all([
    db.query(
      `SELECT COUNT(DISTINCT sad.student_id)::int AS assigned_students
       FROM student_academic_details sad
       WHERE sad.institution_id = $1::uuid
         AND sad.is_active = TRUE
         AND sad.is_current = TRUE
         AND sad.course_id = $2::uuid
         AND sad.campus_course_section_id = $3::uuid`,
      [scoped.institutionId, String(row.course_id || ''), String(row.section_id || '')]
    ),
    db.query(
      `SELECT COUNT(DISTINCT account_id)::int AS read_count
       FROM homework_read_log
       WHERE homework_id = $1::uuid`,
      [homeworkId]
    ),
    scopedToWards
      ? db.query(
        `SELECT
           hrl.account_id::text AS account_id,
           COALESCE(aa.mobile, '-') AS reader_label,
           hrl.read_at::text AS read_at
         FROM homework_read_log hrl
         LEFT JOIN auth_accounts aa ON aa.id = hrl.account_id
         WHERE hrl.homework_id = $1::uuid
           AND hrl.account_id = $2::uuid
         ORDER BY hrl.read_at DESC
         LIMIT 20`,
        [homeworkId, resolved.access.accountId]
      )
      : db.query(
        `SELECT
           hrl.account_id::text AS account_id,
           COALESCE(aa.mobile, '-') AS reader_label,
           hrl.read_at::text AS read_at
         FROM homework_read_log hrl
         LEFT JOIN auth_accounts aa ON aa.id = hrl.account_id
         WHERE hrl.homework_id = $1::uuid
         ORDER BY hrl.read_at DESC
         LIMIT 120`,
        [homeworkId]
      )
  ]);

  const assignedStudents = Number(((assignedOut.rows[0] as { assigned_students?: number } | undefined) || {}).assigned_students || 0);
  const readCount = Number(((readSummaryOut.rows[0] as { read_count?: number } | undefined) || {}).read_count || 0);
  const readRate = assignedStudents > 0 ? Math.round((readCount / assignedStudents) * 1000) / 10 : 0;
  const readSummary = {
    readTrackingVisible: !scopedToWards,
    assignedStudents,
    readCount,
    unreadCount: Math.max(0, assignedStudents - readCount),
    readRate
  };

  return {
    ok: true,
    canCreate: canCreate(resolved.access),
    canEvaluate: canEvaluate(resolved.access),
    canManage: canManage(resolved.access),
    viewerType,
    scopedToWards,
    homework: row,
    attachments: attachmentsOut.rows as Array<Record<string, unknown>>,
    submissions: submissionsOut.rows as Array<Record<string, unknown>>,
    readSummary,
    readLog: readLogOut.rows as Array<Record<string, unknown>>
  };
}

export async function listHomeworkReadLog(input: {
  token: string;
  institutionId?: string;
  homeworkId: string;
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view homework' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const homeworkId = cleanText(input.homeworkId);
  if (!homeworkId) return { ok: false, error: 'homeworkId is required' };

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);

  if(!canManage(resolved.access))return {ok:false,error:'Not allowed to view homework read logs'};
  const logParams:unknown[]=[homeworkId,scoped.institutionId];
  const scopeCheck = await db.query(
    `SELECT 1
     FROM homework h
     WHERE h.id = $1::uuid
       AND h.institution_id = $2::uuid
       AND ${homeworkScope(resolved.access,logParams,true)}
       AND h.is_active = TRUE
     LIMIT 1`,
    logParams
  );
  if (!scopeCheck.rowCount) return { ok: false, error: 'Not allowed to view homework read logs' };

  const countOut = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM homework_read_log hrl
     WHERE hrl.homework_id = $1::uuid`,
    [homeworkId]
  );
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  const out = await db.query(
    `SELECT
       hrl.account_id::text AS account_id,
       COALESCE(aa.mobile, '-') AS reader_label,
       hrl.read_at::text AS read_at
     FROM homework_read_log hrl
     LEFT JOIN auth_accounts aa ON aa.id = hrl.account_id
     WHERE hrl.homework_id = $1::uuid
     ORDER BY hrl.read_at DESC
     LIMIT $2::int
     OFFSET $3::int`,
    [homeworkId, pageSize, (safePage - 1) * pageSize]
  );

  return {
    ok: true,
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows: out.rows as Array<Record<string, unknown>>
  };
}

export async function getHomeworkCalendar(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  sectionId?: string;
  subjectId?: string;
  month?: string;
}): Promise<
  | {
      ok: true;
      viewerType: ViewerType;
      scopedToWards: boolean;
      month: string;
      rows: Array<Record<string, unknown>>;
      totals: Record<string, number>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view homework' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const viewerType = resolveViewerType(resolved.access);
  const scopedToWards = viewerType !== 'GENERAL';
  const linkedWards = scopedToWards
    ? await familyWards(scoped.institutionId, resolved.access)
    : [];
  const linkedStudentIds = linkedWards.map((x) => x.studentId);
  if (scopedToWards && !linkedStudentIds.length) {
    return { ok: true, viewerType, scopedToWards, month: cleanText(input.month) || '', rows: [], totals: { total: 0, published: 0, closed: 0, draft: 0, archived: 0 } };
  }

  const month = /^\d{4}-\d{2}$/.test(cleanText(input.month))
    ? cleanText(input.month)
    : new Date().toISOString().slice(0, 7);
  const fromDate = `${month}-01`;
  const params: unknown[] = [scoped.institutionId, fromDate];
  const where: string[] = [
    'h.institution_id = $1::uuid',
    'h.is_active = TRUE',
    "h.due_at::date >= $2::date",
    "h.due_at::date < ($2::date + INTERVAL '1 month')"
  ];

  if (scopedToWards) {
    params.push(linkedStudentIds);
    where.push(`h.status IN ('PUBLISHED', 'CLOSED')`);
    where.push(
      `EXISTS (
         SELECT 1
         FROM student_academic_details sad
         WHERE sad.student_id = ANY($${params.length}::uuid[])
           AND sad.institution_id = h.institution_id
           AND sad.is_active = TRUE
           AND sad.is_current = TRUE
           AND sad.course_id = h.course_id
           AND sad.campus_course_section_id = h.section_id
       )`
    );
  }

  const campusId = cleanText(input.campusId);
  if (campusId) { params.push(campusId); where.push(`h.campus_id = $${params.length}::uuid`); }
  const courseId = cleanText(input.courseId);
  if (courseId) { params.push(courseId); where.push(`h.course_id = $${params.length}::uuid`); }
  const sectionId = cleanText(input.sectionId);
  if (sectionId) { params.push(sectionId); where.push(`h.section_id = $${params.length}::uuid`); }
  const subjectId = cleanText(input.subjectId);
  if (subjectId) { params.push(subjectId); where.push(`h.subject_id = $${params.length}::uuid`); }

  where.push(homeworkScope(resolved.access,params));
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const out = await db.query(
    `SELECT
       h.due_at::date::text AS due_date,
       COUNT(*)::int AS total_count,
       COUNT(*) FILTER (WHERE h.status = 'PUBLISHED')::int AS published_count,
       COUNT(*) FILTER (WHERE h.status = 'CLOSED')::int AS closed_count,
       COUNT(*) FILTER (WHERE h.status = 'DRAFT')::int AS draft_count,
       COUNT(*) FILTER (WHERE h.status = 'ARCHIVED')::int AS archived_count
     FROM homework h
     ${whereSql}
     GROUP BY h.due_at::date
     ORDER BY h.due_at::date ASC`,
    params
  );

  const rows = (out.rows as Array<Record<string, unknown>>).map((r) => ({
    dueDate: String(r.due_date || ''),
    totalCount: Number(r.total_count || 0),
    publishedCount: Number(r.published_count || 0),
    closedCount: Number(r.closed_count || 0),
    draftCount: Number(r.draft_count || 0),
    archivedCount: Number(r.archived_count || 0)
  }));
  const totals = rows.reduce((acc, row) => {
    acc.total += Number(row.totalCount || 0);
    acc.published += Number(row.publishedCount || 0);
    acc.closed += Number(row.closedCount || 0);
    acc.draft += Number(row.draftCount || 0);
    acc.archived += Number(row.archivedCount || 0);
    return acc;
  }, { total: 0, published: 0, closed: 0, draft: 0, archived: 0 });

  return { ok: true, viewerType, scopedToWards, month, rows, totals };
}

export async function getHomeworkAnalytics(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  sectionId?: string;
  subjectId?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<
  | {
      ok: true;
      viewerType: ViewerType;
      scopedToWards: boolean;
      fromDate: string;
      toDate: string;
      summary: Record<string, number>;
      bySubject: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view homework' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const viewerType = resolveViewerType(resolved.access);
  const scopedToWards = viewerType !== 'GENERAL';
  const linkedWards = scopedToWards
    ? await familyWards(scoped.institutionId, resolved.access)
    : [];
  const linkedStudentIds = linkedWards.map((x) => x.studentId);
  if (scopedToWards && !linkedStudentIds.length) {
    return {
      ok: true,
      viewerType,
      scopedToWards,
      fromDate: normalizeDate(input.fromDate) || '',
      toDate: normalizeDate(input.toDate) || '',
      summary: { totalHomework: 0, totalSubmissions: 0, evaluatedSubmissions: 0, lateSubmissions: 0, completionRate: 0, evaluationRate: 0, lateRate: 0 },
      bySubject: []
    };
  }

  const fromDate = normalizeDate(input.fromDate) || `${new Date().toISOString().slice(0, 7)}-01`;
  const toDate = normalizeDate(input.toDate) || new Date().toISOString().slice(0, 10);
  if (toDate < fromDate) return { ok: false, error: 'toDate must be >= fromDate' };

  const params: unknown[] = [scoped.institutionId, fromDate, toDate];
  const where: string[] = [
    'h.institution_id = $1::uuid',
    'h.is_active = TRUE',
    'h.due_at::date >= $2::date',
    'h.due_at::date <= $3::date'
  ];

  if (scopedToWards) {
    params.push(linkedStudentIds);
    where.push(
      `EXISTS (
         SELECT 1
         FROM student_academic_details sad
         WHERE sad.student_id = ANY($${params.length}::uuid[])
           AND sad.institution_id = h.institution_id
           AND sad.is_active = TRUE
           AND sad.is_current = TRUE
           AND sad.course_id = h.course_id
           AND sad.campus_course_section_id = h.section_id
       )`
    );
  }

  const campusId = cleanText(input.campusId);
  if (campusId) { params.push(campusId); where.push(`h.campus_id = $${params.length}::uuid`); }
  const courseId = cleanText(input.courseId);
  if (courseId) { params.push(courseId); where.push(`h.course_id = $${params.length}::uuid`); }
  const sectionId = cleanText(input.sectionId);
  if (sectionId) { params.push(sectionId); where.push(`h.section_id = $${params.length}::uuid`); }
  const subjectId = cleanText(input.subjectId);
  if (subjectId) { params.push(subjectId); where.push(`h.subject_id = $${params.length}::uuid`); }

  where.push(homeworkScope(resolved.access,params));
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const submissions=scopedToWards?'AND hs.student_id = ANY($4::uuid[])':'';

  const [summaryOut, bySubjectOut] = await Promise.all([
    db.query(
      `SELECT
         COUNT(DISTINCT h.id)::int AS total_homework,
         COUNT(hs.id)::int AS total_submissions,
         COUNT(hs.id) FILTER (WHERE hs.status = 'EVALUATED')::int AS evaluated_submissions,
         COUNT(hs.id) FILTER (WHERE hs.is_late = TRUE)::int AS late_submissions
       FROM homework h
       LEFT JOIN homework_submissions hs
         ON hs.homework_id = h.id
        AND hs.is_active = TRUE
        ${submissions}
       ${whereSql}`,
      params
    ),
    db.query(
      `SELECT
         COALESCE(s.subject_name, 'Unmapped') AS subject_name,
         COUNT(DISTINCT h.id)::int AS total_homework,
         COUNT(hs.id)::int AS total_submissions,
         COUNT(hs.id) FILTER (WHERE hs.status = 'EVALUATED')::int AS evaluated_submissions,
         COUNT(hs.id) FILTER (WHERE hs.is_late = TRUE)::int AS late_submissions
       FROM homework h
       LEFT JOIN institution_subjects s ON s.id = h.subject_id
       LEFT JOIN homework_submissions hs
         ON hs.homework_id = h.id
        AND hs.is_active = TRUE
        ${submissions}
       ${whereSql}
       GROUP BY COALESCE(s.subject_name, 'Unmapped')
       ORDER BY total_homework DESC, subject_name ASC`,
      params
    )
  ]);

  const s = (summaryOut.rows[0] as {
    total_homework?: number;
    total_submissions?: number;
    evaluated_submissions?: number;
    late_submissions?: number;
  } | undefined) || {};
  const totalHomework = Number(s.total_homework || 0);
  const totalSubmissions = Number(s.total_submissions || 0);
  const evaluatedSubmissions = Number(s.evaluated_submissions || 0);
  const lateSubmissions = Number(s.late_submissions || 0);
  const completionRate = totalHomework > 0 ? Math.round((totalSubmissions / totalHomework) * 1000) / 10 : 0;
  const evaluationRate = totalSubmissions > 0 ? Math.round((evaluatedSubmissions / totalSubmissions) * 1000) / 10 : 0;
  const lateRate = totalSubmissions > 0 ? Math.round((lateSubmissions / totalSubmissions) * 1000) / 10 : 0;

  return {
    ok: true,
    viewerType,
    scopedToWards,
    fromDate,
    toDate,
    summary: {
      totalHomework,
      totalSubmissions,
      evaluatedSubmissions,
      lateSubmissions,
      completionRate,
      evaluationRate,
      lateRate
    },
    bySubject: (bySubjectOut.rows as Array<Record<string, unknown>>).map((r) => ({
      subjectName: String(r.subject_name || ''),
      totalHomework: Number(r.total_homework || 0),
      totalSubmissions: Number(r.total_submissions || 0),
      evaluatedSubmissions: Number(r.evaluated_submissions || 0),
      lateSubmissions: Number(r.late_submissions || 0)
    }))
  };
}

async function persistHomeworkAttachment(input: {
  homeworkId: string;
  fileName?: string;
  fileUrl?: string;
  fileDataUrl?: string;
  mimeType?: string;
}): Promise<{
  fileKey: string | null;
  fileUrl: string | null;
  fileName: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  storageProvider: string | null;
}> {
  const directUrl = cleanText(input.fileUrl);
  if (directUrl) {
    return {
      fileKey: directUrl,
      fileUrl: directUrl,
      fileName: cleanText(input.fileName) || 'attachment',
      mimeType: cleanText(input.mimeType) || null,
      fileSizeBytes: null,
      storageProvider: cleanText(input.mimeType) ? 'URL' : null
    };
  }

  const parsed = parseDataUrl(String(input.fileDataUrl || ''));
  if (!parsed) {
    throw new Error('Provide either fileUrl or valid fileDataUrl');
  }

  const ext = safeFileExtFromMime(parsed.mimeType);
  const safeHomeworkId = cleanText(input.homeworkId).replace(/[^a-zA-Z0-9_-]/g, '') || 'homework';
  const fileName = `${safeHomeworkId}-${Date.now()}.${ext}`;
  const relPath = `/${path.posix.join('uploads', 'homework-attachments', fileName)}`;

  const uploadsDir = path.resolve(process.cwd(), 'uploads', 'homework-attachments');
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(path.resolve(uploadsDir, fileName), parsed.buffer);

  return {
    fileKey: relPath,
    fileUrl: relPath,
    fileName: cleanText(input.fileName) || fileName,
    mimeType: parsed.mimeType,
    fileSizeBytes: parsed.buffer.length,
    storageProvider: 'LOCAL'
  };
}

export async function addHomeworkAttachment(input: {
  token: string;
  institutionId?: string;
  homeworkId: string;
  fileName: string;
  fileType?: string;
  mimeType?: string;
  fileUrl?: string;
  fileDataUrl?: string;
  fileKey?: string;
  storageProvider?: string;
  bucketName?: string;
  versionId?: string;
}): Promise<{ ok: true; attachmentId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
  if (!resolved.ok) return resolved;
  if (!canCreate(resolved.access)) return { ok: false, error: 'Not allowed to create/modify homework' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const homeworkId = cleanText(input.homeworkId);
  if (!homeworkId) return { ok: false, error: 'homeworkId is required' };
  const fileName = cleanText(input.fileName);
  if (!fileName) return { ok: false, error: 'fileName is required' };

  const attachmentParams:unknown[]=[homeworkId,scoped.institutionId];
  const homeworkOut = await db.query(
    `SELECT id
     FROM homework h
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND ${homeworkScope(resolved.access,attachmentParams,true)}
       AND is_active = TRUE
     LIMIT 1`,
    attachmentParams
  );
  if (!homeworkOut.rows.length) return { ok: false, error: 'Not allowed to modify homework' };

  let persisted: {
    fileKey: string | null;
    fileUrl: string | null;
    fileName: string;
    mimeType: string | null;
    fileSizeBytes: number | null;
    storageProvider: string | null;
  };

  const explicitFileKey = cleanText(input.fileKey);
  if (explicitFileKey) {
    persisted = {
      fileKey: explicitFileKey,
      fileUrl: cleanText(input.fileUrl) || explicitFileKey,
      fileName,
      mimeType: cleanText(input.mimeType) || null,
      fileSizeBytes: null,
      storageProvider: cleanText(input.storageProvider) || 'REMOTE'
    };
  } else {
    try {
      persisted = await persistHomeworkAttachment({
        homeworkId,
        fileName,
        fileUrl: input.fileUrl,
        fileDataUrl: input.fileDataUrl,
        mimeType: input.mimeType
      });
    } catch (err) {
      return { ok: false, error: String((err as Error)?.message || 'Unable to save attachment') };
    }
  }

  const out = await db.query(
    `INSERT INTO homework_attachments (
       homework_id,
       file_key,
       file_name,
       mime_type,
       file_size_bytes,
       storage_provider,
       bucket_name,
       version_id,
       file_url,
       file_type,
       is_active,
       created_at,
       updated_at
     )
     VALUES (
       $1::uuid,
       NULLIF($2, ''),
       $3,
       NULLIF($4, ''),
       $5,
       NULLIF($6, ''),
       NULLIF($7, ''),
       NULLIF($8, ''),
       NULLIF($9, ''),
       NULLIF($10, ''),
       TRUE,
       NOW(),
       NOW()
     )
     RETURNING id::text AS id`,
    [
      homeworkId,
      persisted.fileKey || '',
      persisted.fileName,
      persisted.mimeType || '',
      persisted.fileSizeBytes,
      cleanText(input.storageProvider) || persisted.storageProvider || '',
      cleanText(input.bucketName) || '',
      cleanText(input.versionId) || '',
      persisted.fileUrl || '',
      cleanText(input.fileType) || 'GENERAL'
    ]
  );
  return { ok: true, attachmentId: String(((out.rows[0] as { id?: string } | undefined) || {}).id || '') };
}
