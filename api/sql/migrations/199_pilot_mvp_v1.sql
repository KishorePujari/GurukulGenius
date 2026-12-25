-- A product restriction, independent of the commercial name and billing rates.
ALTER TABLE institution_licenses ADD COLUMN feature_plan text
  CHECK (feature_plan IN ('PILOT_MVP_V1'));

INSERT INTO software_capability_plan_mappings(plan_code, capability_id, default_enabled)
SELECT 'PILOT_MVP_V1', id, upper(feature_code) IN (
  'AUTH_LOGIN_OTP','AUTH_LOGIN_PASSWORD','DASHBOARD','SYNC_TELEMETRY',
  'INSTITUTION_ONBOARDING','INSTITUTION_MANAGEMENT','CAMPUS_MANAGEMENT','LICENSE_MANAGEMENT',
  'MASTER_DATA_MANAGEMENT','USERS_MANAGEMENT','ROLE_ACCESS_CONTROL','USER_ACCESS_OVERRIDES',
  'USER_INVITATIONS','STUDENT_INVITATIONS','STUDENT_MANAGEMENT','STAFF_MANAGEMENT',
  'ACADEMICS_MANAGEMENT','TIMETABLE','ATTENDANCE_TAKE','ATTENDANCE_REVIEW',
  'ATTENDANCE_COMPLIANCE','ATTENDANCE_PARENT_VIEW','ATTENDANCE_POLICY','ATTENDANCE_LEAVES',
  'ATTENDANCE_REMINDER_ENGINE','NOTIFICATIONS.ATTENDANCE_REMINDER',
  'HOMEWORK','CIRCULARS','DIGITAL_NOTICE_BOARD','COMMUNICATION_CENTER',
  'COMMUNICATION_HOMEWORK','COMMUNICATION_CIRCULAR','NOTIFICATIONS','NOTIFICATIONS_CENTER',
  'PUSH_INTEGRATION','SMS_INTEGRATION','EMAIL_INTEGRATION'
) FROM product_capabilities
ON CONFLICT(plan_code,capability_id) DO UPDATE
SET default_enabled=excluded.default_enabled,is_active=true,updated_at=now();

-- An omitted, inactive or newly registered feature cannot expand a pilot.
CREATE FUNCTION school_plan_allows(school uuid, feature text) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT NOT EXISTS (
    SELECT FROM institution_licenses l WHERE l.institution_id=school AND l.feature_plan IS NOT NULL
    AND NOT EXISTS (
      SELECT FROM software_capability_plan_mappings m
      JOIN product_capabilities c ON c.id=m.capability_id
      WHERE m.plan_code=l.feature_plan AND m.default_enabled AND m.is_active
        AND c.is_active AND c.feature_code=feature
    )
  )
$$;
