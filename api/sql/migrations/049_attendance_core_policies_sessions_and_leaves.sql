BEGIN;

CREATE TABLE IF NOT EXISTS attendance_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE CASCADE,
  course_id UUID REFERENCES institution_courses(id) ON DELETE CASCADE,
  policy_name TEXT,
  attendance_mode TEXT NOT NULL DEFAULT 'PERIODIC' CHECK (attendance_mode IN ('DAILY', 'PERIODIC')),
  required_periods_per_day INT NOT NULL DEFAULT 1,
  allow_leave_marking BOOLEAN NOT NULL DEFAULT TRUE,
  cutoff_time TIME,
  auto_absent_after_cutoff BOOLEAN NOT NULL DEFAULT FALSE,
  notify_teacher_reminder BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_minutes_before INT,
  notify_parent_on_absent BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_policies_lookup
  ON attendance_policies (institution_id, campus_id, course_id, is_active, updated_at DESC);

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  academic_year_id UUID REFERENCES institution_academic_years(id) ON DELETE SET NULL,
  campus_course_section_id UUID NOT NULL REFERENCES campus_course_sections(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  period_no INT NOT NULL DEFAULT 1,
  taken_by_staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  taken_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('OPEN', 'SUBMITTED', 'LOCKED')),
  marked_count INT NOT NULL DEFAULT 0,
  present_count INT NOT NULL DEFAULT 0,
  absent_count INT NOT NULL DEFAULT 0,
  leave_count INT NOT NULL DEFAULT 0,
  late_count INT NOT NULL DEFAULT 0,
  half_day_count INT NOT NULL DEFAULT 0,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campus_course_section_id, attendance_date, period_no)
);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_lookup
  ON attendance_sessions (institution_id, campus_id, attendance_date DESC, period_no, is_active);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_section_lookup
  ON attendance_sessions (campus_course_section_id, attendance_date DESC, period_no, is_active);

CREATE TABLE IF NOT EXISTS attendance_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'HALF_DAY')),
  in_time TIME,
  out_time TIME,
  remarks TEXT,
  marked_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_entries_student_lookup
  ON attendance_entries (institution_id, student_id, status, marked_at DESC, is_active);

CREATE TABLE IF NOT EXISTS student_leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  academic_year_id UUID REFERENCES institution_academic_years(id) ON DELETE SET NULL,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  campus_course_section_id UUID REFERENCES campus_course_sections(id) ON DELETE SET NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  total_days NUMERIC(8,2) NOT NULL DEFAULT 1,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  requested_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  requested_by_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  reviewed_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_leave_requests_lookup
  ON student_leave_requests (institution_id, student_id, status, from_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_student_leave_requests_section_lookup
  ON student_leave_requests (campus_course_section_id, status, from_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS attendance_action_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE CASCADE,
  actor_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  actor_profile_id UUID REFERENCES auth_profiles(id) ON DELETE SET NULL,
  action_code TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  request_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_action_audit_lookup
  ON attendance_action_audit (institution_id, campus_id, action_code, created_at DESC);

COMMIT;
