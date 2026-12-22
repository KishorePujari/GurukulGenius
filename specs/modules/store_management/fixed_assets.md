# Fixed assets and physical verification

Operations > Fixed Assets, gated by FIXED_ASSETS and assets.view. Managers
(assets.manage) register existing equipment, convert one available campus SKU
with procurement.stock, assign/return custody and schedule or complete service.
assets.verify opens a campus count, records tag observations and physical SKU
counts, and closes the report. Inventory counts require procurement.view.
Exclude family and vendor profiles. Resolve institution, campus and actor at
the regional API. Log reads and writes, scope all references, version edits.

POST /v1/store/assets/{schools,campuses,read,register,history,custody,service,
start,observe,finish,rounds,report}. Institution and campus IDs are required
after campus selection. Use integer paise, IST dates, opaque round IDs and
uppercase Code 39 tags. Existing tags are unique within the institution.
Use asset_register, asset_events, asset_rounds and asset_checks; never rewrite
historical counts. No automatic adjustment of inventory or ledger on variance.

Register shows cost, salvage, estimated book value, warranty, service due and
custodian. Estimate straight-line depreciation over completed calendar months
from the in-service day, clamping anniversaries to month end. Do not post
journal entries: current supplier purchases already expense on approval.
A count snapshots assets and available stock on opening. Report missing,
damaged, moved, uncounted and stock differences. Recheck stock movement
since opening before acting on variances; quarantined units are excluded.
No additions after opening enter that round. Test duplicate registration,
campus boundaries, stale edits, maintenance, rounding and closed rounds.

Migration 115. Registration uses an optional tag, optional serial number,
category, name, location, in-service date, cost, residual and life in months.
Optional SKU converts one unit; absent SKU registers existing equipment.
Tags use A-Z, 0-9, period, slash and hyphen. Print and scan the Code 39
label from the register. Service completion is recorded today IST and can
set a specific next date or use an interval. Dashboard alerts are in-page
only, not push notifications. Check staff ID before submitting custody.

Begin one verification round per campus. Search by code or scan, select
the matching record, inspect it and confirm once. Enter zero for absent
stock and mark missing assets explicitly. All observations are final.
Close only after every expected item has been recorded. View historical
rounds under Physical verification. Review exceptions before making separate
inventory corrections. No automatic write-offs, transfers or journal postings.
Tests: tests/assets.test.ts, scripts/check-assets-ui.cjs and the transaction
fixtures in scripts/check-fee-payments.ts.
