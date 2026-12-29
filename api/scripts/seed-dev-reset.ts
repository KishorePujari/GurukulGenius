import { randomUUID } from 'node:crypto';
import { writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from '../src/db.js';
import { env } from '../src/config.js';
import type { PoolClient } from 'pg';

type RoleRow = { id: string; role_code: string; role_name: string };
type InstitutionRow = { id: string; code: string; name: string };
type CampusRow = { id: string; code: string; name: string };
type CourseRow = { id: string; course_code: string; course_name: string };
type SubjectRow = { id: string; subject_name: string };
type AcademicYearRow = { id: string; year_code: string };
type SectionRow = { id: string; campus_id: string; course_id: string; section_name: string };

type DevUser = {
  alias: string;
  roleCode: string;
  roleName: string;
  mobile: string;
  password: string;
  displayName: string;
  institutionCode: string;
  campusCode: string;
  scenarios: string[];
};

const resetBoth=process.argv.includes('--both');
let demo=false;
let DEFAULT_PASSWORD:string, ROLE_MOBILE_BASE:number, INSTITUTION_CODE:string, INSTITUTION_NAME:string;
let SCENARIO_MOBILES:{parentSingle:string;parentMulti:string;teacherParent:string};
function configure(publicDemo:boolean){
  demo=publicDemo;
  DEFAULT_PASSWORD=demo?randomUUID():process.env.DEV_TEST_PASSWORD||'Admin@123';
  ROLE_MOBILE_BASE=demo?9380000000:Number(process.env.DEV_TEST_ROLE_MOBILE_BASE||9390000000);
  INSTITUTION_CODE=demo?env.DEMO_INSTITUTION_CODE:(process.env.DEV_TEST_INSTITUTION_CODE||'GIS').trim().toUpperCase();
  INSTITUTION_NAME=demo?process.env.DEMO_INSTITUTION_NAME||'Gurukul Genius Demo School':process.env.DEV_TEST_INSTITUTION_NAME||'Gurukul International School';
  SCENARIO_MOBILES={
    parentSingle:demo?'9389000101':process.env.DEV_TEST_PARENT_SINGLE_MOBILE||'9399000101',
    parentMulti:demo?'9389000102':process.env.DEV_TEST_PARENT_MULTI_MOBILE||'9399000102',
    teacherParent:demo?'9389000103':process.env.DEV_TEST_TEACHER_PARENT_MOBILE||'9399000103'
  };
}

const CAMPUSES = [
  { code: 'MAIN', name: 'Main Campus' },
  { code: 'EAST', name: 'East Campus' },
  { code: 'WEST', name: 'West Campus' },
  { code: 'NORTH', name: 'North Campus' },
  { code: 'SOUTH', name: 'South Campus' }
] as const;

const COURSES = [
  { code: 'PG', name: 'Playgroup', prePrimary: true },
  { code: 'NUR', name: 'Nursery', prePrimary: true },
  { code: 'LKG', name: 'LKG', prePrimary: true },
  { code: 'UKG', name: 'UKG', prePrimary: true },
  { code: 'G1', name: 'Grade 1', prePrimary: false },
  { code: 'G2', name: 'Grade 2', prePrimary: false },
  { code: 'G3', name: 'Grade 3', prePrimary: false },
  { code: 'G4', name: 'Grade 4', prePrimary: false },
  { code: 'G5', name: 'Grade 5', prePrimary: false },
  { code: 'G6', name: 'Grade 6', prePrimary: false },
  { code: 'G7', name: 'Grade 7', prePrimary: false },
  { code: 'G8', name: 'Grade 8', prePrimary: false },
  { code: 'G9', name: 'Grade 9', prePrimary: false },
  { code: 'G10', name: 'Grade 10', prePrimary: false }
] as const;

const SECTIONS = ['A', 'B'] as const;
const STUDENTS_PER_SECTION = Number(process.env.DEV_TEST_STUDENTS_PER_SECTION || '50');

const SUBJECTS = [
  'Kannada',
  'English',
  'Maths',
  'Science',
  'Social',
  'Computers',
  'Yoga',
  'Sports',
  'Music',
  'Taekwondo'
] as const;



function normalizeAlias(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function titleCase(value: string): string {
  return String(value || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function isoDateOffset(days: number): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + days);
  return now.toISOString().slice(0, 10);
}

function isoTimestampOffset(days: number, hour = 9, minute = 0): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + days);
  now.setUTCHours(hour, minute, 0, 0);
  return now.toISOString();
}

function daySpan(fromDate: string, toDate: string): number {
  const fromMs = Date.parse(`${fromDate}T00:00:00Z`);
  const toMs = Date.parse(`${toDate}T00:00:00Z`);
  return Math.max(1, Math.round((toMs - fromMs) / 86400000) + 1);
}

function profileTypeForRole(roleCode: string): 'STAFF' | 'PARENT' | 'STUDENT' | 'SYSTEM' {
  const code = String(roleCode || '').toUpperCase();
  if (code === 'PARENT') return 'PARENT';
  if (code === 'STUDENT') return 'STUDENT';
  if (code.startsWith('COMPANY_')) return 'SYSTEM';
  return 'STAFF';
}

async function upsertAccountAndProfile(input: {
  client: PoolClient;
  mobile: string;
  password: string;
  displayName: string;
  institutionId: string;
  campusId: string;
  profileType: 'STAFF' | 'PARENT' | 'STUDENT' | 'SYSTEM';
}): Promise<{ accountId: string; profileId: string }> {
  const accountOut = await input.client.query<{ id: string }>(
    `INSERT INTO auth_accounts
      (mobile, password_hash, is_mobile_verified, is_locked, failed_attempts, is_active, created_at, updated_at)
     VALUES
      ($1, crypt($2, gen_salt('bf')), TRUE, FALSE, 0, TRUE, NOW(), NOW())
     ON CONFLICT (mobile)
     DO UPDATE SET
       password_hash = crypt($2, gen_salt('bf')),
       is_mobile_verified = TRUE,
       is_locked = FALSE,
       failed_attempts = 0,
       is_active = TRUE,
       updated_at = NOW()
     RETURNING id::text AS id`,
    [input.mobile, input.password]
  );

  const accountId = String(accountOut.rows[0]?.id || '');
  const existingProfile = await input.client.query<{ id: string }>(
    `SELECT id::text AS id
     FROM auth_profiles
     WHERE account_id = $1::uuid
       AND institution_id = $2::uuid
       AND campus_id = $3::uuid
     ORDER BY created_at ASC
     LIMIT 1`,
    [accountId, input.institutionId, input.campusId]
  );

  let profileId = '';
  if (existingProfile.rowCount) {
    profileId = String(existingProfile.rows[0]?.id || '');
    await input.client.query(
      `UPDATE auth_profiles
       SET display_name = $2,
           profile_type = $3,
           is_active = TRUE,
           updated_at = NOW()
       WHERE id = $1::uuid`,
      [profileId, input.displayName, input.profileType]
    );
  } else {
    const profileOut = await input.client.query<{ id: string }>(
      `INSERT INTO auth_profiles
        (account_id, institution_id, campus_id, display_name, profile_type, is_default, is_active, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3::uuid, $4, $5, TRUE, TRUE, NOW(), NOW())
       RETURNING id::text AS id`,
      [accountId, input.institutionId, input.campusId, input.displayName, input.profileType]
    );
    profileId = String(profileOut.rows[0]?.id || '');
  }

  return { accountId, profileId };
}

async function setProfileRoles(input: {
  client: PoolClient;
  profileId: string;
  roleIds: string[];
  primaryRoleId: string;
}): Promise<void> {
  await input.client.query(
    `UPDATE auth_profile_roles
     SET is_active = FALSE,
         is_primary = FALSE,
         updated_at = NOW()
     WHERE profile_id = $1::uuid`,
    [input.profileId]
  );

  for (const roleId of input.roleIds) {
    await input.client.query(
      `INSERT INTO auth_profile_roles
        (profile_id, role_id, is_primary, is_active, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3, TRUE, NOW(), NOW())
       ON CONFLICT (profile_id, role_id)
       DO UPDATE SET
         is_primary = EXCLUDED.is_primary,
         is_active = TRUE,
         updated_at = NOW()`,
      [input.profileId, roleId, roleId === input.primaryRoleId]
    );
  }
}

async function resetManagedInstitution(client: PoolClient, institutionCode: string): Promise<void> {
  await client.query(
    `DELETE FROM circular_audit_logs
     WHERE institution_id IN (
       SELECT id
       FROM institutions
       WHERE code = $1
     )`,
    [institutionCode]
  );

  await client.query(
    `DELETE FROM circulars
     WHERE institution_id IN (
       SELECT id
       FROM institutions
       WHERE code = $1
     )`,
    [institutionCode]
  );

  await client.query(
    `DELETE FROM institutions
     WHERE code = $1`,
    [institutionCode]
  );
}

async function createInstitution(client: PoolClient): Promise<InstitutionRow> {
  const out = await client.query<InstitutionRow>(
    `INSERT INTO institutions (code, name, timezone, otp_login_enabled, is_active, created_at, updated_at,fixture_data)
     VALUES ($1, $2, 'Asia/Kolkata', TRUE, TRUE, NOW(), NOW(),true)
     RETURNING id::text AS id, code, name`,
    [INSTITUTION_CODE, INSTITUTION_NAME]
  );
  return out.rows[0];
}

async function createCampuses(client: PoolClient, institutionId: string): Promise<CampusRow[]> {
  const rows: CampusRow[] = [];
  for (const campus of CAMPUSES) {
    const out = await client.query<CampusRow>(
      `INSERT INTO campuses (institution_id, code, name, is_active, created_at, updated_at)
       VALUES ($1::uuid, $2, $3, TRUE, NOW(), NOW())
       RETURNING id::text AS id, code, name`,
      [institutionId, campus.code, campus.name]
    );
    rows.push(out.rows[0]);
  }
  return rows;
}

async function ensureCurrentAcademicYear(client: PoolClient, institutionId: string): Promise<AcademicYearRow> {
  const now = new Date();
  const startYear = now.getUTCMonth() + 1 >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const endYear = startYear + 1;
  const yearCode = `${startYear}-${endYear}`;
  const out = await client.query<AcademicYearRow>(
    `INSERT INTO institution_academic_years
      (institution_id, year_code, display_name, start_date, end_date, is_current, is_active, created_at, updated_at)
     VALUES
      ($1::uuid, $2, $2, make_date($3, 6, 1), make_date($4, 5, 31), TRUE, TRUE, NOW(), NOW())
     RETURNING id::text AS id, year_code`,
    [institutionId, yearCode, startYear, endYear]
  );
  return out.rows[0];
}

async function createCourses(client: PoolClient, institutionId: string): Promise<CourseRow[]> {
  const rows: CourseRow[] = [];
  for (let idx = 0; idx < COURSES.length; idx += 1) {
    const c = COURSES[idx];
    const out = await client.query<CourseRow>(
      `INSERT INTO institution_courses
        (institution_id, course_code, course_name, description, sort_order, is_active, created_at, updated_at)
       VALUES
        ($1::uuid, $2, $3, $4, $5, TRUE, NOW(), NOW())
       RETURNING id::text AS id, course_code, course_name`,
      [institutionId, c.code, c.name, `${c.name} curriculum`, idx + 1]
    );
    rows.push(out.rows[0]);
  }
  return rows;
}

async function createSubjects(client: PoolClient, institutionId: string): Promise<SubjectRow[]> {
  const rows: SubjectRow[] = [];
  for (let idx = 0; idx < SUBJECTS.length; idx += 1) {
    const name = SUBJECTS[idx];
    const out = await client.query<SubjectRow>(
      `INSERT INTO institution_subjects (institution_id, subject_name, sort_order, is_active, created_at, updated_at)
       VALUES ($1::uuid, $2, $3, TRUE, NOW(), NOW())
       RETURNING id::text AS id, subject_name`,
      [institutionId, name, idx + 1]
    );
    rows.push(out.rows[0]);
  }
  return rows;
}

async function createOfferingsAndSections(input: {
  client: PoolClient;
  institutionId: string;
  campuses: CampusRow[];
  courses: CourseRow[];
  academicYearId: string;
}): Promise<SectionRow[]> {
  const sectionRows: SectionRow[] = [];
  for (const campus of input.campuses) {
    for (const course of input.courses) {
      const offOut = await input.client.query<{ id: string }>(
        `INSERT INTO campus_course_offerings
          (institution_id, campus_id, course_id, academic_year_id, is_enabled, is_active, seats_planned, seats_filled, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4::uuid, TRUE, TRUE, 500, 0, NOW(), NOW())
         RETURNING id::text AS id`,
        [input.institutionId, campus.id, course.id, input.academicYearId]
      );
      const offeringId = String(offOut.rows[0]?.id || '');

      for (let secIdx = 0; secIdx < SECTIONS.length; secIdx += 1) {
        const sec = SECTIONS[secIdx];
        const sectionOut = await input.client.query<{ id: string }>(
          `INSERT INTO campus_course_sections
            (campus_id, course_id, campus_course_offering_id, section_name, sort_order, is_active, created_at, updated_at)
           VALUES
            ($1::uuid, $2::uuid, $3::uuid, $4, $5, TRUE, NOW(), NOW())
           RETURNING id::text AS id`,
          [campus.id, course.id, offeringId, sec, secIdx + 1]
        );
        sectionRows.push({
          id: String(sectionOut.rows[0]?.id || ''),
          campus_id: campus.id,
          course_id: course.id,
          section_name: sec
        });
      }
    }
  }
  return sectionRows;
}

async function mapSubjectsToCourses(input: {
  client: PoolClient;
  institutionId: string;
  courses: CourseRow[];
  subjects: SubjectRow[];
}): Promise<void> {
  for (const course of input.courses) {
    for (let idx = 0; idx < input.subjects.length; idx += 1) {
      const sub = input.subjects[idx];
      await input.client.query(
        `INSERT INTO institution_course_subject_map
          (institution_id, course_id, institution_subject_id, sort_order, is_active, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4, TRUE, NOW(), NOW())`,
        [input.institutionId, course.id, sub.id, idx + 1]
      );
    }
  }
}

type ScenarioStudentRow = {
  studentId: string;
  campusId: string;
  sectionId: string;
  courseId: string;
  studentName: string;
  studentUniqueId: string;
  admissionNumber: string;
  rollNumber: string;
};

async function loadScenarioStudents(input: {
  client: PoolClient;
  studentIds: string[];
  institutionId: string;
}): Promise<ScenarioStudentRow[]> {
  if (!input.studentIds.length) return [];
  const out = await input.client.query<ScenarioStudentRow>(
    `SELECT
       s.id::text AS student_id,
       sad.campus_id::text AS campus_id,
       sad.campus_course_section_id::text AS section_id,
       sad.course_id::text AS course_id,
       s.full_name AS student_name,
       s.student_unique_id,
       s.admission_number,
       sad.roll_number
     FROM students s
     JOIN student_academic_details sad
       ON sad.student_id = s.id
      AND sad.institution_id = $2::uuid
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     WHERE s.id = ANY($1::uuid[])
     ORDER BY array_position($1::uuid[], s.id)`,
    [input.studentIds, input.institutionId]
  );
  return out.rows.map((row) => ({
    studentId: String((row as any).student_id || ''),
    campusId: String((row as any).campus_id || ''),
    sectionId: String((row as any).section_id || ''),
    courseId: String((row as any).course_id || ''),
    studentName: String((row as any).student_name || ''),
    studentUniqueId: String((row as any).student_unique_id || ''),
    admissionNumber: String((row as any).admission_number || ''),
    rollNumber: String((row as any).roll_number || '')
  }));
}

async function seedStudents(input: {
  client: PoolClient;
  institutionId: string;
  academicYearId: string;
  sections: SectionRow[];
  coursesById: Map<string, CourseRow>;
  boardsByInstitutionDefault?: string | null;
}): Promise<{ total: number; sectionStudentMap: Map<string, string[]>; specialStudentIds: string[] }> {
  let total = 0;
  const sectionStudentMap = new Map<string, string[]>();
  const specialStudentIds: string[] = [];
  let runningNo = 1;

  for (const section of input.sections) {
    const course = input.coursesById.get(section.course_id);
    const list: string[] = [];
    for (let n = 1; n <= STUDENTS_PER_SECTION; n += 1) {
      const seq = String(runningNo).padStart(5, '0');
      const suffix = String(n).padStart(3, '0');
      const uniqueId = `${INSTITUTION_CODE}-${course?.course_code || 'C'}-${section.section_name}-${seq}`;
      const admission = `ADM${seq}`;
      const rollNo = `${course?.course_code || 'C'}${section.section_name}${suffix}`;
      const firstName = ['Aanya','Arjun','Diya','Kabir','Meera','Rohan','Isha','Aditya','Nisha','Kiran'][(n-1)%10];
      const lastName = ['Rao','Reddy','Kumar','Sharma','Nair','Patel','Das','Singh','Joshi','Gowda'][Math.floor((n-1)/10)%10];
      const fullName = `${firstName} ${lastName}`;

      const studentOut = await input.client.query<{ id: string }>(
        `INSERT INTO students
          (institution_id, campus_id, student_unique_id, admission_number, first_name, middle_name, last_name, full_name,
           gender, date_of_birth, blood_group, profile_photo_url, nationality, student_mobile, student_email, whatsapp_number,
           is_active, soft_deleted, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3, $4, $5, NULL, $6, $7,
           CASE WHEN ($8 % 2) = 0 THEN 'MALE' ELSE 'FEMALE' END,
           CURRENT_DATE - make_interval(years => $11::int, days => ($8 % 300)),
           'O+', NULL, 'India', $9, $10, $9, TRUE, FALSE, NOW(), NOW())
         RETURNING id::text AS id`,
        [
          input.institutionId,
          section.campus_id,
          uniqueId,
          admission,
          firstName,
          lastName,
          fullName,
          runningNo,
          `91${String(700000000 + runningNo).padStart(9, '0')}`,
          `student${seq}@${INSTITUTION_CODE.toLowerCase()}.invalid`,
          3+COURSES.findIndex(c=>c.code===course?.course_code)
        ]
      );
      const studentId = String(studentOut.rows[0]?.id || '');

      await input.client.query(
        `INSERT INTO student_academic_details
          (student_id, academic_year_id, institution_id, campus_id, board_id, course_id, campus_course_offering_id,
           campus_course_section_id, roll_number, stream, electives, medium_of_instruction, admission_date,
           admission_type, admission_category, is_current, is_active, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4::uuid, NULL, $5::uuid,
           (SELECT id FROM campus_course_offerings WHERE campus_id = $4::uuid AND course_id = $5::uuid AND academic_year_id = $2::uuid LIMIT 1),
           $6::uuid, $7, 'General', ARRAY[]::text[], 'English', CURRENT_DATE - 120,
           'NEW', 'GENERAL', TRUE, TRUE, NOW(), NOW())`,
        [studentId, input.academicYearId, input.institutionId, section.campus_id, section.course_id, section.id, rollNo]
      );

      const parentMobile = `98${String((demo?20000000:10000000) + runningNo).padStart(8, '0')}`;
      await input.client.query(
        `INSERT INTO student_parents
          (student_id, parent_type, first_name, full_name, mobile_number, email, occupation, employer_name, qualification, annual_income, created_at, updated_at)
         VALUES
          ($1::uuid, 'FATHER', $2, $2, $3, $4, 'Service', 'Private', 'Graduate', 600000, NOW(), NOW())`,
        [studentId, `Parent ${seq}`, parentMobile, `parent${seq}@gis.local`]
      );

      list.push(studentId);
      if (course?.course_code==='G1' && section.section_name==='A' && specialStudentIds.length < 4) specialStudentIds.push(studentId);
      total += 1;
      runningNo += 1;
    }
    sectionStudentMap.set(section.id, list);
  }

  return { total, sectionStudentMap, specialStudentIds };
}

async function seedStaffAndAssignments(input: {
  client: PoolClient;
  institutionId: string;
  campuses: CampusRow[];
  courses: CourseRow[];
  sections: SectionRow[];
  subjects: SubjectRow[];
  roleLookup: Map<string, RoleRow>;
  mainTeacher: { accountId:string; profileId:string; mobile:string };
  teacherParentAccountId: string;
  teacherParentProfileId: string;
}): Promise<{ totalStaff: number }> {
  const softwareRolesOut = await input.client.query<{ id: string; role_code: string }>(
    `SELECT id::text AS id, role_code
     FROM software_class_assignment_roles
     WHERE is_active = TRUE`
  );
  const softwareRoleId = new Map(softwareRolesOut.rows.map((r) => [r.role_code, r.id] as const));
  const primaryRoleId = softwareRoleId.get('PRIMARY_CLASS_TEACHER');
  const secondaryRoleId = softwareRoleId.get('SECONDARY_CLASS_TEACHER');
  const subjectTeacherRoleId = softwareRoleId.get('SUBJECT_TEACHER');
  if (!primaryRoleId || !secondaryRoleId || !subjectTeacherRoleId) {
    throw new Error('Missing class assignment software roles. Run migration 048 first.');
  }

  const teacherRole = input.roleLookup.get('TEACHER');
  if (!teacherRole) throw new Error('TEACHER role missing.');

  const courseById = new Map(input.courses.map((c) => [c.id, c] as const));

  let seq = 1;
  const subjectTeacherPoolByCampus = new Map<string, Map<string, string>>();

  const createTeacher = async (params: {
    campusId: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    mobile: string;
    useExistingAccount?: { accountId: string; profileId: string };
  }): Promise<string> => {
    let accountId = '';
    let profileId = '';

    if (params.useExistingAccount) {
      accountId = params.useExistingAccount.accountId;
      profileId = params.useExistingAccount.profileId;
    } else {
      const seeded = await upsertAccountAndProfile({
        client: input.client,
        mobile: params.mobile,
        password: DEFAULT_PASSWORD,
        displayName: `${params.firstName} ${params.lastName}`,
        institutionId: input.institutionId,
        campusId: params.campusId,
        profileType: 'STAFF'
      });
      accountId = seeded.accountId;
      profileId = seeded.profileId;
      await setProfileRoles({
        client: input.client,
        profileId,
        roleIds: [teacherRole.id],
        primaryRoleId: teacherRole.id
      });
    }

    const staffOut = await input.client.query<{ id: string }>(
      `INSERT INTO staff
        (institution_id, primary_campus_id, staff_unique_id, employee_code, first_name, last_name, full_name,
         gender, date_of_birth, nationality, is_active, soft_deleted, created_by, updated_by, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3, $4, $5, $6, $7,
         'PREFER_NOT_TO_SAY', DATE '1990-01-01' + (($8 % 365) * INTERVAL '1 day'), 'India', TRUE, FALSE,
         $9::uuid, $9::uuid, NOW(), NOW())
       RETURNING id::text AS id`,
      [
        input.institutionId,
        params.campusId,
        `STF${String(seq).padStart(5, '0')}`,
        params.employeeCode,
        params.firstName,
        params.lastName,
        `${params.firstName} ${params.lastName}`,
        seq,
        accountId || null
      ]
    );
    const staffId = String(staffOut.rows[0]?.id || '');

    await input.client.query(
      `INSERT INTO staff_contacts
        (staff_id, mobile_primary, email_official, whatsapp_number, current_city, current_state, current_country, created_by, updated_by, created_at, updated_at)
       VALUES
        ($1::uuid, $2, $3, $2, 'Bengaluru', 'Karnataka', 'India', $4::uuid, $4::uuid, NOW(), NOW())`,
      [staffId, params.mobile, `${params.employeeCode.toLowerCase()}@gis.local`, accountId || null]
    );

    await input.client.query(
      `INSERT INTO staff_employment
        (staff_id, employment_type, staff_category, role_code, joining_date, employment_status, total_experience_years, created_by, updated_by, created_at, updated_at)
       VALUES
        ($1::uuid, 'PERMANENT', 'TEACHING', 'TEACHER', CURRENT_DATE - 400, 'ACTIVE', 3.0, $2::uuid, $2::uuid, NOW(), NOW())`,
      [staffId, accountId || null]
    );

    await input.client.query(
      `INSERT INTO staff_campus_assignments
        (staff_id, campus_id, is_primary, is_active, created_by, updated_by, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, TRUE, TRUE, $3::uuid, $3::uuid, NOW(), NOW())`,
      [staffId, params.campusId, accountId || null]
    );

    seq += 1;
    return staffId;
  };

  for (const campus of input.campuses) {
    const subjectMap = new Map<string, string>();
    for (const subject of input.subjects) {
      const teacherStaffId = await createTeacher({
        campusId: campus.id,
        firstName: `T${subject.subject_name.slice(0, 3)}`,
        lastName: `${campus.code}Hub`,
        employeeCode: `T-${campus.code}-${subject.subject_name.slice(0, 3).toUpperCase()}`,
        mobile: `96${String((demo?20000000:10000000) + seq).padStart(8, '0')}`
      });
      subjectMap.set(subject.id, teacherStaffId);
    }
    subjectTeacherPoolByCampus.set(campus.id, subjectMap);
  }

  let prePrimaryDedicated = 0;
  for (const section of input.sections) {
    const course = courseById.get(section.course_id);
    if (!course) continue;

    if ((COURSES.find((c) => c.code === course.course_code)?.prePrimary || false) === true) {
      const primaryTeacherId = await createTeacher({
        campusId: section.campus_id,
        firstName: `PreP${section.section_name}`,
        lastName: `${course.course_code}`,
        employeeCode: `P-${course.course_code}-${section.section_name}-${String(prePrimaryDedicated + 1).padStart(3, '0')}`,
        mobile: `95${String((demo?20000000:10000000) + seq).padStart(8, '0')}`
      });
      const secondaryTeacherId = await createTeacher({
        campusId: section.campus_id,
        firstName: `PreS${section.section_name}`,
        lastName: `${course.course_code}`,
        employeeCode: `S-${course.course_code}-${section.section_name}-${String(prePrimaryDedicated + 1).padStart(3, '0')}`,
        mobile: `94${String((demo?20000000:10000000) + seq).padStart(8, '0')}`
      });
      prePrimaryDedicated += 1;

      await input.client.query(
        `INSERT INTO class_section_staff_assignments
          (institution_id, campus_course_section_id, software_role_id, institution_subject_id, staff_id, valid_from, remarks, is_active, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, NULL, $4::uuid, CURRENT_DATE - 60, 'Pre-primary primary teacher', TRUE, NOW(), NOW())`,
        [input.institutionId, section.id, primaryRoleId, primaryTeacherId]
      );

      await input.client.query(
        `INSERT INTO class_section_staff_assignments
          (institution_id, campus_course_section_id, software_role_id, institution_subject_id, staff_id, valid_from, remarks, is_active, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, NULL, $4::uuid, CURRENT_DATE - 60, 'Pre-primary secondary teacher', TRUE, NOW(), NOW())`,
        [input.institutionId, section.id, secondaryRoleId, secondaryTeacherId]
      );
      continue;
    }

    const subjectTeacherPool = subjectTeacherPoolByCampus.get(section.campus_id);
    if (!subjectTeacherPool) continue;
    for (const subject of input.subjects) {
      const teacherStaffId = subjectTeacherPool.get(subject.id);
      if (!teacherStaffId) continue;
      await input.client.query(
        `INSERT INTO class_section_staff_assignments
          (institution_id, campus_course_section_id, software_role_id, institution_subject_id, staff_id, valid_from, remarks, is_active, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, CURRENT_DATE - 60, 'Subject teacher mapping', TRUE, NOW(), NOW())`,
        [input.institutionId, section.id, subjectTeacherRoleId, subject.id, teacherStaffId]
      );
    }
  }

  const firstCampus = input.campuses[0];
  const mainTeacher=await createTeacher({campusId:firstCampus.id,firstName:'Anita',lastName:'Rao',
    employeeCode:'T-G1-A',mobile:input.mainTeacher.mobile,useExistingAccount:input.mainTeacher});
  const teacherParentStaffId = await createTeacher({
    campusId: firstCampus.id,
    firstName: 'Teacher',
    lastName: 'Parent',
    employeeCode: 'T-PARENT-001',
    mobile: SCENARIO_MOBILES.teacherParent,
    useExistingAccount: { accountId: input.teacherParentAccountId, profileId: input.teacherParentProfileId }
  });

  const gradeSection = input.sections.find((s) => {
    const c = courseById.get(s.course_id);
    return s.campus_id === firstCampus.id && c?.course_code === 'G1' && s.section_name === 'A';
  });
  const firstSubject = input.subjects[0];
  if (gradeSection && firstSubject) {
    await input.client.query(`INSERT INTO class_section_staff_assignments
      (institution_id,campus_course_section_id,software_role_id,staff_id,valid_from,is_active)
      VALUES ($1,$2,$3,$4,CURRENT_DATE-60,true)`,[input.institutionId,gradeSection.id,primaryRoleId,mainTeacher]);
    await input.client.query(`UPDATE class_section_staff_assignments SET staff_id=$1
      WHERE institution_id=$2 AND campus_course_section_id=$3 AND institution_subject_id=$4 AND is_active`,
      [mainTeacher,input.institutionId,gradeSection.id,input.subjects[1].id]);
    await input.client.query(
      `INSERT INTO class_section_staff_assignments
        (institution_id, campus_course_section_id, software_role_id, institution_subject_id, staff_id, valid_from, remarks, is_active, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, CURRENT_DATE - 20, 'Teacher-parent scenario assignment', TRUE, NOW(), NOW())
       ON CONFLICT (campus_course_section_id, software_role_id, COALESCE(institution_subject_id, '00000000-0000-0000-0000-000000000000'::uuid))
       WHERE is_active = TRUE
       DO UPDATE SET
         staff_id = EXCLUDED.staff_id,
         valid_from = EXCLUDED.valid_from,
         remarks = EXCLUDED.remarks,
         updated_at = NOW()`,
      [input.institutionId, gradeSection.id, subjectTeacherRoleId, firstSubject.id, teacherParentStaffId]
    );
  }

  const totalStaff = seq - 1;
  return { totalStaff };
}

async function seedAttendance(input: {
  client: PoolClient;
  institutionId: string;
  academicYearId: string;
  specialStudentIds?: string[];
}): Promise<void> {
  await input.client.query(
    `WITH days AS (
       SELECT gs::date AS dt
       FROM generate_series(CURRENT_DATE - INTERVAL '21 days', CURRENT_DATE - INTERVAL '1 day', INTERVAL '1 day') gs
       WHERE EXTRACT(ISODOW FROM gs) BETWEEN 1 AND 6
     ),
     sec AS (
       SELECT ccs.id AS section_id,
              ccs.campus_id
       FROM campus_course_sections ccs
       JOIN campus_course_offerings cco ON cco.id = ccs.campus_course_offering_id
       WHERE cco.institution_id = $1::uuid
         AND cco.academic_year_id = $2::uuid
         AND cco.is_active = TRUE
         AND ccs.is_active = TRUE
     )
     INSERT INTO attendance_sessions
      (institution_id, campus_id, academic_year_id, campus_course_section_id, attendance_date, period_no,
       taken_by_staff_id, taken_by_account_id, status, marked_count, present_count, absent_count, leave_count, late_count, half_day_count,
       is_active, created_at, updated_at)
     SELECT
       $1::uuid,
       sec.campus_id,
       $2::uuid,
       sec.section_id,
       days.dt,
       1,
       NULL,
       NULL,
       'SUBMITTED',
       0,0,0,0,0,0,
       TRUE,
       NOW(),
       NOW()
     FROM sec
     CROSS JOIN days` ,
    [input.institutionId, input.academicYearId]
  );

  await input.client.query(
    `INSERT INTO attendance_entries
      (session_id, institution_id, student_id, status, marked_by_account_id, marked_at, is_active, created_at, updated_at)
     SELECT
       s.id,
       s.institution_id,
       sad.student_id,
       CASE
         WHEN r < 0.82 THEN 'PRESENT'
         WHEN r < 0.90 THEN 'ABSENT'
         WHEN r < 0.95 THEN 'LATE'
         WHEN r < 0.98 THEN 'HALF_DAY'
         ELSE 'LEAVE'
       END,
       NULL,
       (s.attendance_date::timestamp + INTERVAL '9 hours 20 minutes'),
       TRUE,
       NOW(),
       NOW()
     FROM (
       SELECT
         sess.id,
         sess.institution_id,
         sess.campus_course_section_id,
         sess.attendance_date,
         random() AS r
       FROM attendance_sessions sess
       WHERE sess.institution_id = $1::uuid
         AND sess.academic_year_id = $2::uuid
         AND sess.is_active = TRUE
     ) s
     JOIN student_academic_details sad
       ON sad.campus_course_section_id = s.campus_course_section_id
      AND sad.institution_id = s.institution_id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE`,
    [input.institutionId, input.academicYearId]
  );

  await input.client.query(
    `UPDATE attendance_entries e
     SET
       status = overrides.status,
       remarks = overrides.remarks,
       updated_at = NOW()
     FROM (
       VALUES
         ($2::text, CURRENT_DATE - 1, 'LATE', 'Reached after school bus delay'),
         ($3::text, CURRENT_DATE - 2, 'HALF_DAY', 'Picked up early for appointment'),
         ($4::text, CURRENT_DATE, 'PRESENT', 'Class demo showcase participant')
     ) AS overrides(student_id, attendance_date, status, remarks)
     , attendance_sessions s
     WHERE e.institution_id = $1::uuid
       AND s.id = e.session_id
       AND s.institution_id = $1::uuid
       AND s.attendance_date = overrides.attendance_date
       AND e.student_id::text = overrides.student_id
       AND e.is_active = TRUE`,
    [input.institutionId, input.specialStudentIds?.[1] || '', input.specialStudentIds?.[2] || '', input.specialStudentIds?.[3] || '']
  );

  await input.client.query(
    `UPDATE attendance_sessions s
     SET marked_count = agg.marked_count,
         present_count = agg.present_count,
         absent_count = agg.absent_count,
         leave_count = agg.leave_count,
         late_count = agg.late_count,
         half_day_count = agg.half_day_count,
         updated_at = NOW()
     FROM (
       SELECT
         session_id,
         COUNT(*)::int AS marked_count,
         COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present_count,
         COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent_count,
         COUNT(*) FILTER (WHERE status = 'LEAVE')::int AS leave_count,
         COUNT(*) FILTER (WHERE status = 'LATE')::int AS late_count,
         COUNT(*) FILTER (WHERE status = 'HALF_DAY')::int AS half_day_count
       FROM attendance_entries
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       GROUP BY session_id
     ) agg
     WHERE agg.session_id = s.id`,
    [input.institutionId]
  );
}

async function seedStudentLeaveRequests(input: {
  client: PoolClient;
  institutionId: string;
  academicYearId: string;
  students: ScenarioStudentRow[];
  parentSingle: { accountId: string; profileId: string };
  parentMulti: { accountId: string; profileId: string };
  teacherParent: { accountId: string; profileId: string };
  reviewerAccountId: string;
}): Promise<number> {
  const [wardOne, wardTwo, wardThree, wardFour] = input.students;
  if (!wardOne || !wardTwo || !wardThree || !wardFour) return 0;

  const leaveScenarios = [
    {
      student: wardOne,
      requester: input.parentSingle,
      fromDate: isoDateOffset(0),
      toDate: isoDateOffset(0),
      reason: 'Fever and doctor-advised rest.',
      status: 'APPROVED',
      reviewNotes: 'Approved. Please submit fitness note if leave extends.',
      attachmentPath: '/demo/leaves/doctor-note-ward-one.pdf',
      attachmentFileName: 'doctor-note-ward-one.pdf',
      createdAt: isoTimestampOffset(-1, 8, 40),
      reviewedAt: isoTimestampOffset(-1, 10, 20)
    },
    {
      student: wardTwo,
      requester: input.parentMulti,
      fromDate: isoDateOffset(1),
      toDate: isoDateOffset(2),
      reason: 'Family function travel.',
      status: 'PENDING',
      reviewNotes: '',
      attachmentPath: null,
      attachmentFileName: null,
      createdAt: isoTimestampOffset(0, 7, 55),
      reviewedAt: null
    },
    {
      student: wardThree,
      requester: input.parentMulti,
      fromDate: isoDateOffset(-3),
      toDate: isoDateOffset(-2),
      reason: 'Viral recovery and rest.',
      status: 'APPROVED',
      reviewNotes: 'Approved for both days.',
      attachmentPath: null,
      attachmentFileName: null,
      createdAt: isoTimestampOffset(-4, 9, 5),
      reviewedAt: isoTimestampOffset(-4, 11, 0)
    },
    {
      student: wardFour,
      requester: input.teacherParent,
      fromDate: isoDateOffset(-6),
      toDate: isoDateOffset(-6),
      reason: 'Personal errand.',
      status: 'REJECTED',
      reviewNotes: 'Please use after-school appointment slot instead.',
      attachmentPath: null,
      attachmentFileName: null,
      createdAt: isoTimestampOffset(-7, 8, 30),
      reviewedAt: isoTimestampOffset(-7, 12, 15)
    },
    {
      student: wardTwo,
      requester: input.parentMulti,
      fromDate: isoDateOffset(5),
      toDate: isoDateOffset(5),
      reason: 'Outstation visit.',
      status: 'CANCELLED',
      reviewNotes: '',
      attachmentPath: null,
      attachmentFileName: null,
      createdAt: isoTimestampOffset(-2, 18, 0),
      reviewedAt: null
    },
    {
      student: wardOne,
      requester: input.parentSingle,
      fromDate: isoDateOffset(7),
      toDate: isoDateOffset(7),
      reason: 'Temple visit with grandparents.',
      status: 'PENDING',
      reviewNotes: '',
      attachmentPath: null,
      attachmentFileName: null,
      createdAt: isoTimestampOffset(0, 18, 30),
      reviewedAt: null
    }
  ];

  for (const item of leaveScenarios) {
    await input.client.query(
      `INSERT INTO student_leave_requests
        (institution_id, campus_id, academic_year_id, student_id, campus_course_section_id,
         from_date, to_date, total_days, reason, attachment_path, attachment_file_name, status,
         requested_by_account_id, requested_by_profile_id, reviewed_by_account_id, reviewed_at, review_notes,
         is_active, created_by, updated_by, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid,
         $6::date, $7::date, $8::numeric, $9, $10, $11, $12,
         $13::uuid, $14::uuid, CASE WHEN $12 IN ('APPROVED', 'REJECTED') THEN $15::uuid ELSE NULL END,
         CASE WHEN $12 IN ('APPROVED', 'REJECTED') THEN $16::timestamptz ELSE NULL END, NULLIF($17, ''),
         TRUE, $13::uuid, COALESCE(CASE WHEN $12 IN ('APPROVED', 'REJECTED') THEN $15::uuid END, $13::uuid), $18::timestamptz, COALESCE($16::timestamptz, $18::timestamptz))`,
      [
        input.institutionId,
        item.student.campusId,
        input.academicYearId,
        item.student.studentId,
        item.student.sectionId,
        item.fromDate,
        item.toDate,
        daySpan(item.fromDate, item.toDate),
        item.reason,
        item.attachmentPath,
        item.attachmentFileName,
        item.status,
        item.requester.accountId,
        item.requester.profileId,
        input.reviewerAccountId,
        item.reviewedAt,
        item.reviewNotes,
        item.createdAt
      ]
    );
  }

  await input.client.query(
    `UPDATE attendance_entries e
     SET status = 'LEAVE',
         remarks = COALESCE(NULLIF(e.remarks, ''), 'Approved leave request'),
         updated_at = NOW()
     FROM attendance_sessions s
     JOIN student_leave_requests r
       ON r.institution_id = s.institution_id
      AND r.campus_course_section_id = s.campus_course_section_id
      AND s.attendance_date BETWEEN r.from_date AND r.to_date
      AND r.status = 'APPROVED'
      AND r.is_active = TRUE
     WHERE e.session_id = s.id
       AND e.student_id = r.student_id
       AND e.institution_id = $1::uuid
       AND e.is_active = TRUE`,
    [input.institutionId]
  );

  await input.client.query(
    `UPDATE attendance_sessions s
     SET marked_count = agg.marked_count,
         present_count = agg.present_count,
         absent_count = agg.absent_count,
         leave_count = agg.leave_count,
         late_count = agg.late_count,
         half_day_count = agg.half_day_count,
         updated_at = NOW()
     FROM (
       SELECT
         session_id,
         COUNT(*)::int AS marked_count,
         COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present_count,
         COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent_count,
         COUNT(*) FILTER (WHERE status = 'LEAVE')::int AS leave_count,
         COUNT(*) FILTER (WHERE status = 'LATE')::int AS late_count,
         COUNT(*) FILTER (WHERE status = 'HALF_DAY')::int AS half_day_count
       FROM attendance_entries
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       GROUP BY session_id
     ) agg
     WHERE agg.session_id = s.id`,
    [input.institutionId]
  );

  return leaveScenarios.length;
}

async function seedCirculars(input: {
  client: PoolClient;
  institutionId: string;
  campusId: string;
  parentWardStudentIds: string[];
  parentProfiles: Array<{ profileId: string; studentId: string }>;
  teacherProfileId: string;
  creatorAccountId: string;
  creatorProfileId: string;
}): Promise<number> {
  const uniqueParentProfileAudiences = Array.from(
    new Map(
      input.parentProfiles
        .filter((row) => row.profileId)
        .map((row) => [row.profileId, { audienceType: 'PROFILE', roleCode: null, profileId: row.profileId, wardId: null }])
    ).values()
  );

  const scenarios = [
    {
      code: 'CIR-001',
      title: 'Weekly Learning Snapshot',
      contentText: 'This week includes reading practice, maths revision, and science observation tasks for parents to review at home.',
      circularType: 'INFORMATION',
      priority: 'NORMAL',
      responseMode: 'NONE',
      requiresAcknowledgement: false,
      requiresResponse: false,
      dueAt: null,
      issueDate: isoDateOffset(-6),
      createdAt: isoTimestampOffset(-6, 9, 15),
      audiences: [
        { audienceType: 'ROLE', roleCode: 'PARENT', profileId: null, wardId: null }
      ],
      attachments: [
        { fileName: 'weekly-learning-plan.pdf', fileType: 'PDF', mimeType: 'application/pdf', fileUrl: '/demo/circulars/weekly-learning-plan.pdf' }
      ],
      acknowledgedProfiles: [],
      reads: input.parentProfiles.map((row) => row.profileId),
      responses: []
    },
    {
      code: 'CIR-002',
      title: 'Exam Hall Discipline Guidelines',
      contentText: 'Parents are requested to review the examination discipline and reporting instructions with their wards.',
      circularType: 'ACKNOWLEDGEMENT',
      priority: 'HIGH',
      responseMode: 'ACKNOWLEDGE',
      requiresAcknowledgement: true,
      requiresResponse: false,
      dueAt: isoTimestampOffset(1, 18, 0),
      issueDate: isoDateOffset(-4),
      createdAt: isoTimestampOffset(-4, 8, 45),
      audiences: uniqueParentProfileAudiences,
      attachments: [],
      acknowledgedProfiles: [input.parentProfiles[0]?.profileId, input.parentProfiles[1]?.profileId].filter(Boolean),
      reads: input.parentProfiles.map((row) => row.profileId),
      responses: []
    },
    {
      code: 'CIR-003',
      title: 'Science Museum Trip Consent',
      contentText: 'Please confirm if your ward can join the science museum trip scheduled this week.',
      circularType: 'CONSENT',
      priority: 'HIGH',
      responseMode: 'CONSENT',
      requiresAcknowledgement: false,
      requiresResponse: true,
      dueAt: isoTimestampOffset(2, 17, 30),
      issueDate: isoDateOffset(-3),
      createdAt: isoTimestampOffset(-3, 10, 0),
      audiences: uniqueParentProfileAudiences,
      attachments: [
        { fileName: 'trip-itinerary.pdf', fileType: 'PDF', mimeType: 'application/pdf', fileUrl: '/demo/circulars/trip-itinerary.pdf' }
      ],
      acknowledgedProfiles: [],
      reads: input.parentProfiles.map((row) => row.profileId),
      responses: [
        { profileId: input.parentProfiles[0]?.profileId, studentId: input.parentProfiles[0]?.studentId, responseMode: 'CONSENT', consentValue: true, submittedAt: isoTimestampOffset(-2, 11, 20) },
        { profileId: input.parentProfiles[1]?.profileId, studentId: input.parentProfiles[1]?.studentId, responseMode: 'CONSENT', consentValue: true, submittedAt: isoTimestampOffset(-2, 12, 5) },
        { profileId: input.parentProfiles[2]?.profileId, studentId: input.parentProfiles[2]?.studentId, responseMode: 'CONSENT', consentValue: false, submittedAt: isoTimestampOffset(-2, 16, 0) }
      ]
    },
    {
      code: 'CIR-004',
      title: 'Preferred Workshop Theme Poll',
      contentText: 'Vote for the workshop theme your ward is most excited about this month.',
      circularType: 'POLL',
      priority: 'NORMAL',
      responseMode: 'SINGLE_SELECT',
      requiresAcknowledgement: false,
      requiresResponse: true,
      dueAt: isoTimestampOffset(3, 20, 0),
      issueDate: isoDateOffset(-2),
      createdAt: isoTimestampOffset(-2, 9, 40),
      audiences: uniqueParentProfileAudiences,
      attachments: [],
      responseOptions: [
        { optionCode: 'ROBOTICS', optionLabel: 'Robotics Lab', sortOrder: 1 },
        { optionCode: 'ART', optionLabel: 'Creative Art Studio', sortOrder: 2 },
        { optionCode: 'AERO', optionLabel: 'Aero Modelling', sortOrder: 3 }
      ],
      acknowledgedProfiles: [],
      reads: input.parentProfiles.map((row) => row.profileId),
      responses: [
        { profileId: input.parentProfiles[0]?.profileId, studentId: input.parentProfiles[0]?.studentId, responseMode: 'SINGLE_SELECT', selectedOptionCode: 'ROBOTICS', submittedAt: isoTimestampOffset(-1, 14, 30) },
        { profileId: input.parentProfiles[1]?.profileId, studentId: input.parentProfiles[1]?.studentId, responseMode: 'SINGLE_SELECT', selectedOptionCode: 'ART', submittedAt: isoTimestampOffset(-1, 15, 0) },
        { profileId: input.parentProfiles[2]?.profileId, studentId: input.parentProfiles[2]?.studentId, responseMode: 'SINGLE_SELECT', selectedOptionCode: 'ROBOTICS', submittedAt: isoTimestampOffset(-1, 16, 10) }
      ]
    },
    {
      code: 'CIR-005',
      title: 'Class Photo Registration',
      contentText: 'Confirm whether your ward would like to join the annual class photo order.',
      circularType: 'REGISTRATION',
      priority: 'NORMAL',
      responseMode: 'YES_NO',
      requiresAcknowledgement: false,
      requiresResponse: true,
      dueAt: isoTimestampOffset(0, 18, 45),
      issueDate: isoDateOffset(-1),
      createdAt: isoTimestampOffset(-1, 8, 15),
      audiences: uniqueParentProfileAudiences,
      attachments: [],
      acknowledgedProfiles: [],
      reads: [input.parentProfiles[0]?.profileId, input.parentProfiles[1]?.profileId].filter(Boolean),
      responses: [
        { profileId: input.parentProfiles[0]?.profileId, studentId: input.parentProfiles[0]?.studentId, responseMode: 'YES_NO', yesNoValue: true, submittedAt: isoTimestampOffset(-1, 18, 0) },
        { profileId: input.parentProfiles[1]?.profileId, studentId: input.parentProfiles[1]?.studentId, responseMode: 'YES_NO', yesNoValue: false, submittedAt: isoTimestampOffset(-1, 19, 5) }
      ]
    },
    {
      code: 'CIR-006',
      title: 'Updated School Safety Undertaking',
      contentText: 'Please acknowledge the revised arrival, pickup, and visitor safety guidance.',
      circularType: 'ACKNOWLEDGEMENT',
      priority: 'HIGH',
      responseMode: 'ACKNOWLEDGE',
      requiresAcknowledgement: true,
      requiresResponse: false,
      dueAt: isoTimestampOffset(-1, 17, 30),
      issueDate: isoDateOffset(-8),
      createdAt: isoTimestampOffset(-8, 9, 20),
      audiences: [
        { audienceType: 'ROLE', roleCode: 'PARENT', profileId: null, wardId: null }
      ],
      attachments: [],
      acknowledgedProfiles: [input.parentProfiles[0]?.profileId].filter(Boolean),
      reads: [input.parentProfiles[0]?.profileId, input.parentProfiles[1]?.profileId].filter(Boolean),
      responses: []
    }
  ];

  let createdCount = 0;
  for (const scenario of scenarios) {
    const circularOut = await input.client.query<{ id: string }>(
      `INSERT INTO circulars
        (institution_id, campus_id, circular_code, title, content_text, circular_type, priority_level, response_mode,
         due_at, issue_date, requires_acknowledgement, requires_response, status, created_by, updated_by,
         is_active, soft_deleted, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8,
         NULLIF($9, '')::timestamptz, $10::date, $11, $12, 'PUBLISHED', $13::uuid, $13::uuid,
         TRUE, FALSE, $14::timestamptz, $14::timestamptz)
       RETURNING id::text AS id`,
      [
        input.institutionId,
        input.campusId,
        scenario.code,
        scenario.title,
        scenario.contentText,
        scenario.circularType,
        scenario.priority,
        scenario.responseMode,
        scenario.dueAt || '',
        scenario.issueDate,
        scenario.requiresAcknowledgement,
        scenario.requiresResponse,
        input.creatorProfileId,
        scenario.createdAt
      ]
    );
    const circularId = String(circularOut.rows[0]?.id || '');
    if (!circularId) continue;
    createdCount += 1;

    for (const audience of scenario.audiences) {
      await input.client.query(
        `INSERT INTO circular_audience
          (circular_id, audience_type, role_code, campus_id, profile_id, is_active, created_at)
         VALUES
          ($1::uuid, $2, NULLIF($3, ''), $4::uuid, NULLIF($5, '')::uuid, TRUE, $6::timestamptz)`,
        [
          circularId,
          audience.audienceType,
          audience.roleCode || '',
          input.campusId,
          audience.audienceType === 'WARD' ? audience.wardId || '' : audience.profileId || '',
          scenario.createdAt
        ]
      );
    }

    for (const attachment of scenario.attachments || []) {
      await input.client.query(
        `INSERT INTO circular_attachments
          (circular_id, file_name, file_type, mime_type, file_url, storage_provider, created_by, created_at)
         VALUES
          ($1::uuid, $2, $3, $4, $5, 'DEMO', $6::uuid, $7::timestamptz)`,
        [circularId, attachment.fileName, attachment.fileType, attachment.mimeType, attachment.fileUrl, input.creatorProfileId, scenario.createdAt]
      );
    }

    const optionIdByCode = new Map<string, string>();
    for (const option of scenario.responseOptions || []) {
      const optionOut = await input.client.query<{ id: string }>(
        `INSERT INTO circular_response_options
          (circular_id, option_code, option_label, sort_order, is_active, created_at)
         VALUES
          ($1::uuid, $2, $3, $4, TRUE, $5::timestamptz)
         RETURNING id::text AS id`,
        [circularId, option.optionCode, option.optionLabel, option.sortOrder, scenario.createdAt]
      );
      optionIdByCode.set(option.optionCode, String(optionOut.rows[0]?.id || ''));
    }

    for (const profileId of scenario.reads || []) {
      if (!profileId) continue;
      await input.client.query(
        `INSERT INTO circular_delivery_log
          (circular_id, profile_id, channel, delivery_status, delivered_at, created_at)
         VALUES
          ($1::uuid, $2::uuid, 'IN_APP', 'DELIVERED', $3::timestamptz, $3::timestamptz)
         ON CONFLICT (circular_id, profile_id, channel)
         DO UPDATE SET delivery_status = EXCLUDED.delivery_status, delivered_at = EXCLUDED.delivered_at`,
        [circularId, profileId, scenario.createdAt]
      );
      await input.client.query(
        `INSERT INTO circular_read_log
          (circular_id, profile_id, read_at, created_at)
         VALUES
          ($1::uuid, $2::uuid, $3::timestamptz, $3::timestamptz)
         ON CONFLICT (circular_id, profile_id)
         DO UPDATE SET read_at = EXCLUDED.read_at`,
        [circularId, profileId, scenario.createdAt]
      );
    }

    for (const profileId of scenario.acknowledgedProfiles || []) {
      if (!profileId) continue;
      await input.client.query(
        `INSERT INTO circular_acknowledgements
          (circular_id, profile_id, acked_at, created_at)
         VALUES
          ($1::uuid, $2::uuid, $3::timestamptz, $3::timestamptz)
         ON CONFLICT (circular_id, profile_id)
         DO UPDATE SET acked_at = EXCLUDED.acked_at`,
        [circularId, profileId, scenario.createdAt]
      );
    }

    for (const response of scenario.responses || []) {
      if (!response.profileId) continue;
      const responseOut = await input.client.query<{ id: string }>(
        `INSERT INTO circular_responses
          (circular_id, profile_id, student_id, response_mode, yes_no_value, selected_option_id, free_text_value, quantity_value, consent_value, submitted_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, NULLIF($3, '')::uuid, $4, $5, NULLIF($6, '')::uuid, NULLIF($7, ''), $8, $9, $10::timestamptz, $10::timestamptz)
         ON CONFLICT (circular_id, profile_id, COALESCE(student_id, '00000000-0000-0000-0000-000000000000'::uuid))
         DO UPDATE SET
           response_mode = EXCLUDED.response_mode,
           yes_no_value = EXCLUDED.yes_no_value,
           selected_option_id = EXCLUDED.selected_option_id,
           free_text_value = EXCLUDED.free_text_value,
           quantity_value = EXCLUDED.quantity_value,
           consent_value = EXCLUDED.consent_value,
           submitted_at = EXCLUDED.submitted_at,
           updated_at = EXCLUDED.updated_at
         RETURNING id::text AS id`,
        [
          circularId,
          response.profileId,
          response.studentId || '',
          response.responseMode,
          typeof response.yesNoValue === 'boolean' ? response.yesNoValue : null,
          response.selectedOptionCode ? optionIdByCode.get(response.selectedOptionCode) || '' : '',
          response.freeTextValue || '',
          typeof response.quantityValue === 'number' ? response.quantityValue : null,
          typeof response.consentValue === 'boolean' ? response.consentValue : null,
          response.submittedAt
        ]
      );
      const circularResponseId = String(responseOut.rows[0]?.id || '');
      for (const optionCode of response.multiOptionCodes || []) {
        const optionId = optionIdByCode.get(optionCode);
        if (!optionId || !circularResponseId) continue;
        await input.client.query(
          `INSERT INTO circular_multi_select_responses
            (circular_response_id, option_id, created_at)
           VALUES
            ($1::uuid, $2::uuid, $3::timestamptz)`,
          [circularResponseId, optionId, response.submittedAt]
        );
      }
    }

    for (const profile of input.parentProfiles) {
      await input.client.query(
        `INSERT INTO circular_compliance_status
          (circular_id, profile_id, delivery_status, read_status, acknowledgement_status, response_status, due_status, updated_at)
         VALUES
          ($1::uuid, $2::uuid,
           $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (circular_id, profile_id)
         DO UPDATE SET
           delivery_status = EXCLUDED.delivery_status,
           read_status = EXCLUDED.read_status,
           acknowledgement_status = EXCLUDED.acknowledgement_status,
           response_status = EXCLUDED.response_status,
           due_status = EXCLUDED.due_status,
           updated_at = NOW()`,
        [
          circularId,
          profile.profileId,
          (scenario.reads || []).includes(profile.profileId) ? 'DELIVERED' : 'PENDING',
          (scenario.reads || []).includes(profile.profileId) ? 'READ' : 'UNREAD',
          (scenario.acknowledgedProfiles || []).includes(profile.profileId) ? 'ACKNOWLEDGED' : (scenario.requiresAcknowledgement ? 'PENDING' : 'NOT_REQUIRED'),
          (scenario.responses || []).some((row) => row.profileId === profile.profileId) ? 'SUBMITTED' : (scenario.requiresResponse ? 'PENDING' : 'NOT_REQUIRED'),
          !scenario.dueAt ? 'NOT_DUE' : (Date.parse(scenario.dueAt) > Date.now() ? 'PENDING' : 'OVERDUE')
        ]
      );
    }
  }

  return createdCount;
}

async function seedHomework(input: {
  client: PoolClient;
  institutionId: string;
  academicYearId: string;
  teacherAccountId: string;
  teacherProfileId: string;
}): Promise<number> {
  const out = await input.client.query<{ count: string }>(
    `WITH sec AS (
       SELECT
         ccs.id AS section_id,
         cco.campus_id,
         cco.course_id
       FROM campus_course_sections ccs
       JOIN campus_course_offerings cco ON cco.id = ccs.campus_course_offering_id
       WHERE cco.institution_id = $1::uuid
         AND cco.academic_year_id = $2::uuid
         AND cco.is_active = TRUE
         AND ccs.is_active = TRUE
     ),
     pairs AS (
       SELECT
         sec.section_id,
         sec.campus_id,
         sec.course_id,
         icsm.institution_subject_id,
         row_number() OVER (PARTITION BY sec.section_id ORDER BY icsm.sort_order, icsm.institution_subject_id) AS rn
       FROM sec
       JOIN institution_course_subject_map icsm
         ON icsm.course_id = sec.course_id
        AND icsm.institution_id = $1::uuid
        AND icsm.is_active = TRUE
     )
     INSERT INTO homework
     (institution_id, campus_id, course_id, section_id, subject_id, academic_year_id,
       title, description, assignment_type, difficulty_level, estimated_time_minutes, max_marks,
       assigned_by_account_id, assigned_by_profile_id, assigned_at, due_at, allow_resubmission, status,
       is_active, created_at, updated_at, content_language_code)
     SELECT
       $1::uuid,
       pairs.campus_id,
       pairs.course_id,
       pairs.section_id,
       pairs.institution_subject_id,
       $2::uuid,
       'Week Task: ' || subj.subject_name || ' #' || pairs.rn,
       'Complete ' || subj.subject_name || ' practice for this week and submit in notebook.',
       'WRITTEN',
       CASE WHEN pairs.rn % 3 = 0 THEN 'HIGH' WHEN pairs.rn % 3 = 1 THEN 'MEDIUM' ELSE 'LOW' END,
       30,
       25,
       $3::uuid,
       $4::uuid,
       NOW() - ((pairs.rn % 7) || ' days')::interval,
       NOW() + ((pairs.rn % 3 + 1) || ' days')::interval,
       TRUE,
       'PUBLISHED',
       TRUE,
       NOW(),
       NOW(),
       'kn'
     FROM pairs
     JOIN institution_subjects subj
       ON subj.id = pairs.institution_subject_id
     RETURNING id`,
    [input.institutionId, input.academicYearId, input.teacherAccountId, input.teacherProfileId]
  );

  return Number(out.rowCount || 0);
}

// Exclusive development reset: never cascade into a database containing other schools.
async function clearFixtureDatabase(client:PoolClient){
  if(!['localhost','127.0.0.1','[::1]'].includes(new URL(env.DATABASE_URL).hostname)
    ||env.DEMO_INSTITUTION_CODE!=='GURU'||(process.env.DEV_TEST_INSTITUTION_CODE||'GIS')!=='GIS')
    throw Error('Expected local GIS/GURU fixtures');
  await client.query("SET LOCAL lock_timeout='5s'");
  await client.query('LOCK TABLE institutions,auth_accounts IN ACCESS EXCLUSIVE MODE');
  const unsafe=await client.query(`SELECT FROM institutions WHERE fixture_data IS NOT TRUE OR code NOT IN ('GIS','GURU')
    UNION ALL SELECT FROM auth_profiles WHERE institution_id IS NULL LIMIT 1`);
  if(unsafe.rowCount)throw Error('Refusing to clear unrecognized schools or profiles');
  await client.query('CREATE TEMP TABLE old_fixture_users ON COMMIT DROP AS SELECT DISTINCT account_id FROM auth_profiles');
  await client.query('TRUNCATE institutions CASCADE');
  await client.query(`DELETE FROM auth_accounts WHERE id IN (SELECT account_id FROM old_fixture_users)
    OR mobile ~ '^93000000(0[0-9]|1[0-7])$' OR mobile='9999999999'`);
}

async function validateSchool(client:PoolClient,school:string){
  await client.query(`CREATE TEMP TABLE fixture_links ON COMMIT DROP AS
    SELECT p.id profile_id,s.id student_id,'PARENT' role_code FROM students s
    JOIN student_parents g ON g.student_id=s.id JOIN auth_accounts a ON a.mobile=g.mobile_number
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=s.institution_id AND p.campus_id=s.campus_id
    WHERE s.institution_id=$1 UNION ALL
    SELECT p.id,s.id,'STUDENT' FROM students s JOIN auth_accounts a ON a.mobile=s.student_mobile
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=s.institution_id AND p.campus_id=s.campus_id
    WHERE s.institution_id=$1`,[school]);
  const invalid=await client.query(`SELECT p.id FROM auth_profiles p JOIN auth_profile_roles pr ON pr.profile_id=p.id
    JOIN roles r ON r.id=pr.role_id
    LEFT JOIN fixture_links f ON f.profile_id=p.id AND f.role_code=r.role_code
    WHERE p.institution_id=$1 AND r.role_code IN ('PARENT','STUDENT')
    GROUP BY p.id,p.display_name HAVING count(DISTINCT f.student_id)<>CASE WHEN p.display_name='Parent Multi Ward' THEN 2 ELSE 1 END`,[school]);
  if(invalid.rowCount)throw Error('Missing or ambiguous family links');
  await client.query(`INSERT INTO family_communication_receipts(institution_id,campus_id,module,record_id,student_id,profile_id,read_at,acknowledged_at)
    SELECT c.institution_id,c.campus_id,'circular',c.id,f.student_id,l.profile_id,l.read_at,a.acked_at
    FROM circulars c JOIN circular_read_log l ON l.circular_id=c.id
    JOIN fixture_links f ON f.profile_id=l.profile_id AND f.role_code='PARENT'
    LEFT JOIN circular_acknowledgements a ON a.circular_id=c.id AND a.profile_id=l.profile_id
    WHERE c.institution_id=$1 ON CONFLICT DO NOTHING`,[school]);
  await client.query('DROP TABLE fixture_links');
}

async function run(): Promise<void> {
  if (env.NODE_ENV !== 'development' || (process.env.DEPLOY_ENV && process.env.DEPLOY_ENV!=='development')) {
    throw new Error('Blocked: development database only.');
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    if(resetBoth)await clearFixtureDatabase(client);
    let helper='';
    for(const isDemo of resetBoth?[true,false]:[process.argv.includes('--demo')]){
    configure(isDemo);
    const existing=await client.query('SELECT fixture_data FROM institutions WHERE code=$1 FOR UPDATE',[INSTITUTION_CODE]);
    if(existing.rowCount && !existing.rows[0].fixture_data) throw new Error('Refusing to reset a non-fixture school.');
    await resetManagedInstitution(client, INSTITUTION_CODE);

    const institution = await createInstitution(client);
    const campuses = await createCampuses(client, institution.id);
    const academicYear = await ensureCurrentAcademicYear(client, institution.id);
    const courses = await createCourses(client, institution.id);
    const subjects = await createSubjects(client, institution.id);

    await mapSubjectsToCourses({ client, institutionId: institution.id, courses, subjects });
    const sections = await createOfferingsAndSections({
      client,
      institutionId: institution.id,
      campuses,
      courses,
      academicYearId: academicYear.id
    });

    const roleOut = await client.query<RoleRow>(
      `SELECT id::text AS id, role_code, role_name
       FROM roles
       WHERE is_active = TRUE
       ORDER BY (role_code IN ('HR_ADMIN','VENDOR')),role_code ASC`
    );
    if (!roleOut.rowCount) throw new Error('No active roles found.');
    const rolesByCode = new Map(roleOut.rows.map((r) => [r.role_code, r] as const));

    const users: DevUser[] = [];
    const baselineRoleSeed = new Map<string, { accountId: string; profileId: string }>();
    for (let idx = 0; idx < roleOut.rows.length; idx += 1) {
      const role = roleOut.rows[idx];
      if(demo&&role.role_code.startsWith('COMPANY_'))continue;
      const mobile = String(ROLE_MOBILE_BASE + idx);
      const seeded = await upsertAccountAndProfile({
        client,
        mobile,
        password: DEFAULT_PASSWORD,
        displayName: `${titleCase(role.role_code)} Test`,
        institutionId: institution.id,
        campusId: campuses[0].id,
        profileType: profileTypeForRole(role.role_code)
      });
      await setProfileRoles({
        client,
        profileId: seeded.profileId,
        roleIds: [role.id],
        primaryRoleId: role.id
      });
      baselineRoleSeed.set(role.role_code, seeded);

      users.push({
        alias: normalizeAlias(role.role_code),
        roleCode: role.role_code,
        roleName: role.role_name,
        mobile,
        password: DEFAULT_PASSWORD,
        displayName: `${titleCase(role.role_code)} Test`,
        institutionCode: institution.code,
        campusCode: campuses[0].code,
        scenarios: ['ROLE_BASELINE']
      });
    }

    const parentRole = rolesByCode.get('PARENT');
    const teacherRole = rolesByCode.get('TEACHER');
    if (!parentRole || !teacherRole) {
      throw new Error('PARENT/TEACHER roles are required for scenario users.');
    }

    const parentSingle = await upsertAccountAndProfile({
      client,
      mobile: SCENARIO_MOBILES.parentSingle,
      password: DEFAULT_PASSWORD,
      displayName: 'Parent Single Ward',
      institutionId: institution.id,
      campusId: campuses[0].id,
      profileType: 'PARENT'
    });
    await setProfileRoles({ client, profileId: parentSingle.profileId, roleIds: [parentRole.id], primaryRoleId: parentRole.id });

    const parentMulti = await upsertAccountAndProfile({
      client,
      mobile: SCENARIO_MOBILES.parentMulti,
      password: DEFAULT_PASSWORD,
      displayName: 'Parent Multi Ward',
      institutionId: institution.id,
      campusId: campuses[0].id,
      profileType: 'PARENT'
    });
    await setProfileRoles({ client, profileId: parentMulti.profileId, roleIds: [parentRole.id], primaryRoleId: parentRole.id });

    const teacherParent = await upsertAccountAndProfile({
      client,
      mobile: SCENARIO_MOBILES.teacherParent,
      password: DEFAULT_PASSWORD,
      displayName: 'Teacher Parent User',
      institutionId: institution.id,
      campusId: campuses[0].id,
      profileType: 'STAFF'
    });
    await setProfileRoles({
      client,
      profileId: teacherParent.profileId,
      roleIds: [teacherRole.id, parentRole.id],
      primaryRoleId: teacherRole.id
    });
    await client.query('SELECT split_profile_contexts($1)',[teacherParent.profileId]);
    const familyProfile=await client.query(`SELECT id FROM auth_profiles WHERE context_parent_id=$1
      AND institution_id=$2 AND account_id=$3 AND profile_type='PARENT' AND is_active`,
      [teacherParent.profileId,institution.id,teacherParent.accountId]);
    const teacherAsParent={accountId:teacherParent.accountId,profileId:familyProfile.rows[0].id};

    const coursesById = new Map(courses.map((c) => [c.id, c] as const));
    const studentSeed = await seedStudents({
      client,
      institutionId: institution.id,
      academicYearId: academicYear.id,
      sections:sections.slice().sort((a,b)=>Number(b.campus_id===campuses[0].id)-Number(a.campus_id===campuses[0].id)),
      coursesById
    });

    const [wardOne, wardTwo, wardThree, wardFour] = studentSeed.specialStudentIds;
    if (wardOne) {
      await client.query(
        `UPDATE student_parents SET mobile_number = $2, full_name = 'Parent Single Ward', first_name = 'Parent Single'
         WHERE student_id = $1::uuid AND parent_type = 'FATHER'`,
        [wardOne, SCENARIO_MOBILES.parentSingle]
      );
    }
    if (wardTwo) {
      await client.query(
        `UPDATE student_parents SET mobile_number = $2, full_name = 'Parent Multi Ward', first_name = 'Parent Multi'
         WHERE student_id = $1::uuid AND parent_type = 'FATHER'`,
        [wardTwo, SCENARIO_MOBILES.parentMulti]
      );
    }
    if (wardThree) {
      await client.query(
        `UPDATE student_parents SET mobile_number = $2, full_name = 'Parent Multi Ward', first_name = 'Parent Multi'
         WHERE student_id = $1::uuid AND parent_type = 'FATHER'`,
        [wardThree, SCENARIO_MOBILES.parentMulti]
      );
    }
    if (wardFour) {
      await client.query(
        `UPDATE student_parents SET mobile_number = $2, full_name = 'Teacher Parent', first_name = 'Teacher Parent'
         WHERE student_id = $1::uuid AND parent_type = 'FATHER'`,
        [wardFour, SCENARIO_MOBILES.teacherParent]
      );
    }

    const login=(role:string)=>users.find(u=>u.roleCode===role)!.mobile;
    if(!wardFour)throw Error('Need four linked Grade 1 students');
    await client.query(`UPDATE students SET student_mobile=$1 WHERE institution_id=$2 AND id=$3`,
      [login('STUDENT'),institution.id,wardOne]);
    await client.query(`INSERT INTO student_parents(student_id,parent_type,first_name,full_name,mobile_number)
      VALUES($1,'MOTHER','Anjali','Anjali Rao',$2)`,[wardOne,login('PARENT')]);
    const staffSeed = await seedStaffAndAssignments({
      client,
      institutionId: institution.id,
      campuses,
      courses,
      sections,
      subjects,
      roleLookup: rolesByCode,
      mainTeacher:{...baselineRoleSeed.get('TEACHER')!,mobile:login('TEACHER')},
      teacherParentAccountId: teacherParent.accountId,
      teacherParentProfileId: teacherParent.profileId
    });

    const scenarioStudents = await loadScenarioStudents({
      client,
      studentIds: studentSeed.specialStudentIds,
      institutionId: institution.id
    });

    await seedAttendance({
      client,
      institutionId: institution.id,
      academicYearId: academicYear.id,
      specialStudentIds: studentSeed.specialStudentIds
    });
    const leaveCount = await seedStudentLeaveRequests({
      client,
      institutionId: institution.id,
      academicYearId: academicYear.id,
      students: scenarioStudents,
      parentSingle,
      parentMulti,
      teacherParent:teacherAsParent,
      reviewerAccountId: baselineRoleSeed.get('PRINCIPAL')?.accountId || teacherParent.accountId
    });
    const circularCount = await seedCirculars({
      client,
      institutionId: institution.id,
      campusId: campuses[0].id,
      parentWardStudentIds: studentSeed.specialStudentIds,
      parentProfiles: [
        { profileId: parentSingle.profileId, studentId: wardOne || '' },
        { profileId: parentMulti.profileId, studentId: wardTwo || '' },
        { profileId: parentMulti.profileId, studentId: wardThree || '' },
        { profileId: teacherAsParent.profileId, studentId: wardFour || '' },
        { profileId:baselineRoleSeed.get('PARENT')!.profileId, studentId:wardOne }
      ].filter((row) => row.profileId && row.studentId),
      teacherProfileId: teacherParent.profileId,
      creatorAccountId: baselineRoleSeed.get('SUPER_ADMIN')?.accountId || teacherParent.accountId,
      creatorProfileId: baselineRoleSeed.get('SUPER_ADMIN')?.profileId || teacherParent.profileId
    });
    const homeworkCount = await seedHomework({
      client,
      institutionId: institution.id,
      academicYearId: academicYear.id,
      teacherAccountId: teacherParent.accountId,
      teacherProfileId: teacherParent.profileId
    });

    users.push(
      {
        alias: 'parent_single_ward',
        roleCode: 'PARENT',
        roleName: 'Parent',
        mobile: SCENARIO_MOBILES.parentSingle,
        password: DEFAULT_PASSWORD,
        displayName: 'Parent Single Ward',
        institutionCode: institution.code,
        campusCode: campuses[0].code,
        scenarios: ['PARENT_SINGLE_WARD']
      },
      {
        alias: 'parent_multi_ward',
        roleCode: 'PARENT',
        roleName: 'Parent',
        mobile: SCENARIO_MOBILES.parentMulti,
        password: DEFAULT_PASSWORD,
        displayName: 'Parent Multi Ward',
        institutionCode: institution.code,
        campusCode: campuses[0].code,
        scenarios: ['PARENT_MULTI_WARD']
      },
      {
        alias: 'teacher_parent',
        roleCode: 'TEACHER,PARENT',
        roleName: 'Teacher + Parent',
        mobile: SCENARIO_MOBILES.teacherParent,
        password: DEFAULT_PASSWORD,
        displayName: 'Teacher Parent User',
        institutionCode: institution.code,
        campusCode: campuses[0].code,
        scenarios: ['TEACHER_PARENT_COMBINED', 'HOMEWORK_AUTHORING']
      }
    );

    await client.query(`WITH posts AS (INSERT INTO circulars
      (institution_id,campus_id,circular_code,title,content_text,circular_type,response_mode,requires_acknowledgement,
        status,created_by,updated_by,issue_date,published_on)
      VALUES ($1,$2,'NTC-LIBRARY','Library week','Bring a favourite book for the class reading circle.','INFORMATION','NONE',false,'PUBLISHED',$3,$3,current_date,now()),
             ($1,$2,'CIR-READING','Reading journal','Please check the reading journal and acknowledge this message.','ACKNOWLEDGEMENT','ACKNOWLEDGE',true,'PUBLISHED',$3,$3,current_date,now())
      RETURNING id,campus_id)
      INSERT INTO circular_audience(circular_id,campus_id,audience_type,is_active) SELECT id,campus_id,'ALL',true FROM posts`,
      [institution.id,campuses[0].id,baselineRoleSeed.get('SUPER_ADMIN')!.profileId]);
    await validateSchool(client,institution.id);
    console.log(INSTITUTION_CODE,{students:studentSeed.total,staff:staffSeed.totalStaff,homeworkCount,leaveCount,circularCount});
    if(demo)continue;

    helper =
      '(function () {\n' +
      '  window.GG_DEV_TEST_USERS = ' +
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          generatedBy: 'npm run seed:dev:reset',
          institution: {
            code: institution.code,
            name: institution.name,
            campuses: campuses.map((c) => ({ code: c.code, name: c.name })),
            academicYear: academicYear.year_code
          },
          defaultPassword: DEFAULT_PASSWORD,
          scenarios: [
            {
              code: 'ROLE_BASELINE',
              title: 'Role Baseline',
              description: 'One user per active role.',
              aliases: users.filter((u) => u.scenarios.includes('ROLE_BASELINE')).map((u) => u.alias)
            },
            {
              code: 'PARENT_SINGLE_WARD',
              title: 'Parent with One Ward',
              description: 'Single ward mapped parent account.',
              aliases: ['parent_single_ward']
            },
            {
              code: 'PARENT_MULTI_WARD',
              title: 'Parent with Two Wards',
              description: 'Two wards mapped parent account.',
              aliases: ['parent_multi_ward']
            },
            {
              code: 'TEACHER_PARENT_COMBINED',
              title: 'Teacher + Parent Same Login',
              description: 'Staff and parent role on same account.',
              aliases: ['teacher_parent']
            }
          ],
          users
        },
        null,
        2
      ) +
      ';\n})();\n';

    }
    for(const table of ['students','student_parents','auth_accounts','auth_profiles','auth_profile_roles','student_academic_details'])await client.query('ANALYZE '+table);
    await client.query('COMMIT');
    if(helper)await writeFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dev_test_users.js'),helper,'utf8');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await db.end();
  }
}

run().catch((error) => {
  console.error('[seed-dev-reset] failed:', error);
  process.exit(1);
});
