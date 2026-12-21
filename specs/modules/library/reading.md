# Digital reading
Migration 097 adds one optional digital edition per campus title, reading
records keyed by student and title, and campus usage totals. A restricted
edition does not hide the shared physical catalogue or confer download access
through a recommendation. School and campus gates apply before every action.

POST /v1/library/:action, using the circulation session and scope:
- list tabs Digital, Reading, Recommended and Reports (management).
- resource attaches an HTTPS link or PDF (5 MiB max), sets visibility
  to Campus, Staff or one active current section. hide withdraws access.
- open rechecks visibility, returns the link or file, and audits access.
- progress updates a linked student's own percentage with a revision check.
- recommend assigns a catalogue title and note to a current campus student.
- report returns paged summary rows for CSV. No student names in exports.

Manage Library uses library.manage. Library uses library.view.
Parents may read their selected child's records, not edit progress.
Library managers can review student reading and assign recommendations.
Manual suggestions only; no AI processing or third-party upload service.
