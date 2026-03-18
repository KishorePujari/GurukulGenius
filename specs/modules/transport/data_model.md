# Transport Module Data Model

## vehicles

Fields:
- id
- institution_id
- campus_id
- vehicle_number
- vehicle_type_code_value_id
- registration_number
- capacity
- gps_device_reference nullable
- cctv_enabled
- panic_button_enabled
- status
- created_at
- updated_at
- created_by
- updated_by

---

## vehicle_compliance_records

Fields:
- id
- institution_id
- vehicle_id
- document_type_code
- document_number nullable
- issue_date nullable
- expiry_date nullable
- file_key nullable
- verification_status
- reminder_thresholds_json nullable
- verified_by nullable
- verified_at nullable
- remarks nullable
- created_at
- updated_at
- created_by
- updated_by

---

## routes

Fields:
- id
- institution_id
- campus_id
- route_code
- route_name
- route_type_code_value_id nullable
- one_way_enabled
- status
- created_at
- updated_at
- created_by
- updated_by

---

## route_stops

Fields:
- id
- institution_id
- route_id
- stop_name
- stop_order
- pickup_time nullable
- drop_time nullable
- geofence_lat nullable
- geofence_lng nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## driver_vehicle_assignments

Fields:
- id
- institution_id
- campus_id
- vehicle_id
- driver_staff_id
- attendant_staff_id nullable
- route_id nullable
- effective_from
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## driver_compliance_records

Fields:
- id
- institution_id
- staff_id
- document_type_code
- document_number nullable
- issue_date nullable
- expiry_date nullable
- file_key nullable
- verification_status
- reminder_thresholds_json nullable
- verified_by nullable
- verified_at nullable
- remarks nullable
- created_at
- updated_at
- created_by
- updated_by

Purpose:
Track driver DL and other role-specific compliance.

---

## student_transport_mappings

Fields:
- id
- institution_id
- campus_id
- student_id
- route_id
- pickup_stop_id nullable
- drop_stop_id nullable
- usage_type
- effective_from
- effective_to nullable
- status
- created_at
- updated_at
- created_by
- updated_by

---

## trips

Fields:
- id
- institution_id
- campus_id
- route_id
- vehicle_id
- driver_staff_id nullable
- attendant_staff_id nullable
- trip_date
- trip_type
- scheduled_start_time nullable
- actual_start_time nullable
- actual_end_time nullable
- trip_status
- delay_reason nullable
- created_at
- updated_at
- created_by
- updated_by

---

## vehicle_live_locations

Fields:
- id
- institution_id
- vehicle_id
- trip_id nullable
- latitude
- longitude
- heading nullable
- speed nullable
- recorded_at
- ingest_source nullable

Purpose:
Latest or historical location samples.

---

## boarding_events

Fields:
- id
- institution_id
- trip_id
- student_id
- stop_id nullable
- event_type
- event_time
- capture_method
- captured_by nullable
- notes nullable
- created_at

Values:
- BOARDED
- DEBOARDED
- MISSED
- MANUAL_OVERRIDE

---

## transport_alert_logs

Fields:
- id
- institution_id
- student_id nullable
- trip_id nullable
- vehicle_id nullable
- alert_type
- channel_code nullable
- notification_queue_id nullable
- alert_status
- created_at
- sent_at nullable

---

## transport_incidents

Fields:
- id
- institution_id
- campus_id nullable
- trip_id nullable
- vehicle_id nullable
- raised_by
- incident_type
- priority_code
- incident_status
- acknowledged_by nullable
- acknowledged_at nullable
- closed_by nullable
- closed_at nullable
- notes nullable
- created_at
- updated_at