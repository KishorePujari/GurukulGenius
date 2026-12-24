-- Existing receipts must remain replayable. Notice receipts have their own table.
ALTER TABLE offline_workflow_receipts ADD CONSTRAINT offline_operation_allowed
  CHECK (operation IN ('marks','lesson','ride','roll','issue','return','renew','handover',
                       'repair','progress','dispatch'));
