# Staff HR UI Behavior

## Institution Selector Rule
- if accessible institution count = 1, auto-select institution and hide selector
- if accessible institution count > 1, show selector
- all API calls continue to pass effective institution_id

## Core UX
- list pages should keep filter row and paging row visually separated
- form dialogs should follow fixed shell with scrollable body + sticky action footer
- field-level errors should be consistent with global validation pattern
