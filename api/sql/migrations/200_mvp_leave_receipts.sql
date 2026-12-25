ALTER TABLE offline_workflow_receipts DROP CONSTRAINT offline_operation_allowed,
  ADD CONSTRAINT offline_operation_allowed CHECK (operation IN
    ('marks','lesson','ride','roll','issue','return','renew','handover','repair','progress','dispatch',
     'ticket','respond','observe','compliance','amend','cycle','indicator','assessment','leave'));

CREATE INDEX student_leave_active_dates ON student_leave_requests
  (institution_id,student_id,from_date,to_date)
  WHERE is_active AND status IN ('PENDING','APPROVED');
