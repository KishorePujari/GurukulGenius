# Attendance UI Behavior

## Default Views by Device
- Desktop: table / review matrix
- Tablet: gallery-first with optional table
- Mobile: focus carousel by default

## Supported View Modes
- table
- gallery
- focus carousel
- seating layout

## Marking UX
- bulk actions supported
- leave-aware rows/cards highlighted
- progress indicator always visible
- status colors must match design system
- quick save and submit states required

## Review UX
- sticky headers in matrix
- clear editable vs locked cells
- correction indicators visible
- filters remain sticky where practical

## Parent UX
- simple summary first
- trend graph
- monthly calendar
- class-average comparison, not other student identities
- leave status visible

## Required States
- loading
- empty
- no access
- error/retry
- read-only

## Institution Selector Rule
- if accessible institution count = 1, auto-select institution and hide selector
- if accessible institution count > 1, show selector and require explicit change where needed
