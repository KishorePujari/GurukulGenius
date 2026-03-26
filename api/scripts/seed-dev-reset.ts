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

const DEFAULT_PASSWORD = String(process.env.DEV_TEST_PASSWORD || 'Admin@123');
const ROLE_MOBILE_BASE = Number(process.env.DEV_TEST_ROLE_MOBILE_BASE || '9390000000');
const INSTITUTION_CODE = String(process.env.DEV_TEST_INSTITUTION_CODE || 'GIS').trim().toUpperCase();
const INSTITUTION_NAME = String(process.env.DEV_TEST_INSTITUTION_NAME || 'Gurukul International School').trim();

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

const SCENARIO_MOBILES = {
  parentSingle: String(process.env.DEV_TEST_PARENT_SINGLE_MOBILE || '9399000101'),
  parentMulti: String(process.env.DEV_TEST_PARENT_MULTI_MOBILE || '9399000102'),
  teacherParent: String(process.env.DEV_TEST_TEACHER_PARENT_MOBILE || '9399000103')
} as const;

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
    `DELETE FROM institutions
     WHERE code = $1`,
    [institutionCode]
  );
}

async function createInstitution(client: PoolClient): Promise<InstitutionRow> {
  const out = await client.query<InstitutionRow>(
    `INSERT INTO institutions (code, name, timezone, otp_login_enabled, is_active, created_at, updated_at)
     VALUES ($1, $2, 'Asia/Kolkata', TRUE, TRUE, NOW(), NOW())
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
      const firstName = `Student${seq}`;
      const lastName = `${course?.course_code || 'C'}${section.section_name}`;
      const fullName = `${firstName} ${lastName}`;

      const studentOut = await input.client.query<{ id: string }>(
        `INSERT INTO students
          (institution_id, campus_id, student_unique_id, admission_number, first_name, middle_name, last_name, full_name,
           gender, date_of_birth, blood_group, profile_photo_url, nationality, student_mobile, student_email, whatsapp_number,
           is_active, soft_deleted, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3, $4, $5, NULL, $6, $7,
           CASE WHEN ($8 % 2) = 0 THEN 'MALE' ELSE 'FEMALE' END,
           DATE '2012-06-01' + (($8 % 365) * INTERVAL '1 day'),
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
          `student${seq.toLowerCase()}@gis.local`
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

      const parentMobile = `98${String(10000000 + runningNo).padStart(8, '0')}`;
      await input.client.query(
        `INSERT INTO student_parents
          (student_id, parent_type, first_name, full_name, mobile_number, email, occupation, employer_name, qualification, annual_income, created_at, updated_at)
         VALUES
          ($1::uuid, 'FATHER', $2, $2, $3, $4, 'Service', 'Private', 'Graduate', 600000, NOW(), NOW())`,
        [studentId, `Parent ${seq}`, parentMobile, `parent${seq}@gis.local`]
      );

      list.push(studentId);
      if (specialStudentIds.length < 4) specialStudentIds.push(studentId);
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
        mobile: `96${String(10000000 + seq).padStart(8, '0')}`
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
        mobile: `95${String(10000000 + seq).padStart(8, '0')}`
      });
      const secondaryTeacherId = await createTeacher({
        campusId: section.campus_id,
        firstName: `PreS${section.section_name}`,
        lastName: `${course.course_code}`,
        employeeCode: `S-${course.course_code}-${section.section_name}-${String(prePrimaryDedicated + 1).padStart(3, '0')}`,
        mobile: `94${String(10000000 + seq).padStart(8, '0')}`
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
}): Promise<void> {
  await input.client.query(
    `WITH days AS (
       SELECT gs::date AS dt
       FROM generate_series(CURRENT_DATE - INTERVAL '60 days', CURRENT_DATE - INTERVAL '1 day', INTERVAL '1 day') gs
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
         WHEN r < 0.83 THEN 'PRESENT'
         WHEN r < 0.91 THEN 'ABSENT'
         WHEN r < 0.96 THEN 'LATE'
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

async function run(): Promise<void> {
  if (env.NODE_ENV !== 'development' && process.env.ALLOW_DEV_SEED !== 'true') {
    throw new Error('Blocked: seed-dev-reset can run only in development (or set ALLOW_DEV_SEED=true).');
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');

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
       ORDER BY role_code ASC`
    );
    if (!roleOut.rowCount) throw new Error('No active roles found.');
    const rolesByCode = new Map(roleOut.rows.map((r) => [r.role_code, r] as const));

    const users: DevUser[] = [];
    for (let idx = 0; idx < roleOut.rows.length; idx += 1) {
      const role = roleOut.rows[idx];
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

    const coursesById = new Map(courses.map((c) => [c.id, c] as const));
    const studentSeed = await seedStudents({
      client,
      institutionId: institution.id,
      academicYearId: academicYear.id,
      sections,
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

    const staffSeed = await seedStaffAndAssignments({
      client,
      institutionId: institution.id,
      campuses,
      courses,
      sections,
      subjects,
      roleLookup: rolesByCode,
      teacherParentAccountId: teacherParent.accountId,
      teacherParentProfileId: teacherParent.profileId
    });

    await seedAttendance({ client, institutionId: institution.id, academicYearId: academicYear.id });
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

    await client.query('COMMIT');

    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const outPath = path.join(projectRoot, 'web', 'dev_test_users.js');
    const outContent =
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

    await writeFile(outPath, outContent, 'utf8');

    console.log(`Seed reset complete for ${institution.code} (${institution.name})`);
    console.log(`Campuses=${campuses.length}, Courses=${courses.length}, Sections=${sections.length}, Students=${studentSeed.total}, Staff=${staffSeed.totalStaff}, Homework=${homeworkCount}`);
    console.table(
      users.map((u) => ({
        alias: u.alias,
        role: u.roleCode,
        mobile: u.mobile,
        scenarios: u.scenarios.join(','),
        password: u.password
      }))
    );
    console.log(`Generated helper data: ${outPath}`);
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
