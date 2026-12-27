# Staff HR UI Behavior

Registration Settings uses the shared school and campus designer. Switching
institution, registration type or scope prompts before discarding edits.
Employee creation and editing use the published registration rules. Campus,
category, role and employment changes update applicable requirements.
Use Documents for receipt and verification status; no files are stored here.
HR Settings redirects to Registration Settings. Payroll defaults belong to
Salary Settings. Human Resources only appears for authorized destinations.

## Institution Selector Rule
- if accessible institution count = 1, auto-select institution and hide selector
- if accessible institution count > 1, show selector
- all API calls continue to pass effective institution_id

## Core UX
- list pages should keep filter row and paging row visually separated
- form dialogs should follow fixed shell with scrollable body + sticky action footer
- field-level errors should be consistent with global validation pattern
