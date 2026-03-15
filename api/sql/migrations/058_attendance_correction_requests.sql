-- 058_attendance_correction_requests.sql
-- Attendance correction workflow: request -> review -> apply.

CREATE TABLE IF NOT EXISTS attendance_correction_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  campus_id UUID REFERENCES campuses(id) ON DELETE SET NULL,
  campus_course_section_id UUID NOT NULL REFERENCES campus_course_sections(id) ON DELETE CASCADE,
  session_id UUID REFERENCES attendance_sessions(id) ON DELETE SET NULL,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  period_no INT NOT NULL DEFAULT 1,
  old_status TEXT NOT NULL CHECK (old_status IN ('PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY', 'NOT_MARKED')),
  requested_status TEXT NOT NULL CHECK (requested_status IN ('PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY')),
  reason TEXT NOT NULL,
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

CREATE INDEX IF NOT EXISTS idx_attendance_correction_requests_lookup
  ON attendance_correction_requests (institution_id, status, attendance_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_correction_requests_section_lookup
  ON attendance_correction_requests (campus_course_section_id, status, attendance_date DESC);
