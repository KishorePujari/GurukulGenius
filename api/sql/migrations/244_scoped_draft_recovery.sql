ALTER TABLE offline_workflow_receipts DROP CONSTRAINT offline_operation_allowed,
  ADD CONSTRAINT offline_operation_allowed CHECK (operation IN
    ('marks','lesson','ride','roll','issue','return','renew','handover','repair','progress','dispatch',
     'ticket','respond','observe','compliance','amend','cycle','indicator','assessment','leave',
     'homework','publishWork','employeeLeave','dashboardLayout','privateDraft'));

-- Preserve ambiguous legacy records without assigning them to a different role.
ALTER TABLE private_school_drafts ADD COLUMN role_code text;
UPDATE private_school_drafts d SET role_code = m.role_code
FROM (SELECT pr.profile_id,min(r.role_code) AS role_code
      FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id
      GROUP BY pr.profile_id HAVING count(*)=1) m
WHERE m.profile_id=d.profile_id;
ALTER TABLE private_school_drafts DROP CONSTRAINT private_school_drafts_pkey,
  ADD COLUMN draft_id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY;
CREATE UNIQUE INDEX private_draft_campus ON private_school_drafts
  (institution_id,profile_id,role_code,campus_id,kind) WHERE campus_id IS NOT NULL;
CREATE UNIQUE INDEX private_draft_institution ON private_school_drafts
  (institution_id,profile_id,role_code,kind) WHERE campus_id IS NULL;
