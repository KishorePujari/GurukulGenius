-- 074_circulars_response_and_compliance_expansion.sql
-- Adds missing response tables, compliance tracking, and delivery logs for full Circulars feature set.

BEGIN;

-- Response options for polls/choices
CREATE TABLE IF NOT EXISTS circular_response_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  option_code text NOT NULL,
  option_label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_circular_response_options_circular_code
  ON circular_response_options(circular_id, option_code)
  WHERE is_active = true;

-- Structured responses
CREATE TABLE IF NOT EXISTS circular_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles(id),
  response_mode text NOT NULL,
  yes_no_value boolean NULL,
  selected_option_id uuid NULL REFERENCES circular_response_options(id),
  free_text_value text NULL,
  quantity_value numeric NULL,
  consent_value boolean NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(circular_id, profile_id)
);

-- Multi-select responses
CREATE TABLE IF NOT EXISTS circular_multi_select_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_response_id uuid NOT NULL REFERENCES circular_responses(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES circular_response_options(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Delivery tracking
CREATE TABLE IF NOT EXISTS circular_delivery_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles(id),
  channel text NOT NULL,
  delivery_status text NOT NULL DEFAULT 'PENDING',
  delivered_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_circular_delivery_log_circular_profile_channel
  ON circular_delivery_log(circular_id, profile_id, channel);

-- Read tracking
CREATE TABLE IF NOT EXISTS circular_read_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles(id),
  read_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(circular_id, profile_id)
);

-- Compliance status (fast lookup)
CREATE TABLE IF NOT EXISTS circular_compliance_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circular_id uuid NOT NULL REFERENCES circulars(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles(id),
  delivery_status text NOT NULL DEFAULT 'PENDING',
  read_status text NOT NULL DEFAULT 'UNREAD',
  acknowledgement_status text NOT NULL DEFAULT 'PENDING',
  response_status text NOT NULL DEFAULT 'PENDING',
  due_status text NOT NULL DEFAULT 'NOT_DUE',
  last_reminder_at timestamptz NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(circular_id, profile_id)
);

-- Add missing fields to circulars
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS issue_date date NULL;
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS content_html text NULL;
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS payment_required boolean NOT NULL DEFAULT false;
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS payment_reference_type text NULL;
ALTER TABLE circulars ADD COLUMN IF NOT EXISTS payment_reference_id uuid NULL;

-- Add missing fields to circular_audience
ALTER TABLE circular_audience ADD COLUMN IF NOT EXISTS course_id uuid NULL REFERENCES institution_courses(id);
ALTER TABLE circular_audience ADD COLUMN IF NOT EXISTS section_id uuid NULL REFERENCES campus_course_sections(id);

-- Add missing fields to circular_acknowledgements
ALTER TABLE circular_acknowledgements ADD COLUMN IF NOT EXISTS ip_address inet NULL;
ALTER TABLE circular_acknowledgements ADD COLUMN IF NOT EXISTS device_info jsonb NULL;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_circular_responses_circular
  ON circular_responses(circular_id);

CREATE INDEX IF NOT EXISTS idx_circular_delivery_log_circular_status
  ON circular_delivery_log(circular_id, delivery_status);

CREATE INDEX IF NOT EXISTS idx_circular_read_log_circular
  ON circular_read_log(circular_id);

CREATE INDEX IF NOT EXISTS idx_circular_compliance_status_circular_due
  ON circular_compliance_status(circular_id, due_status);

COMMIT;