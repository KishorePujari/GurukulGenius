# UI Design System

This document is the source of truth for the Gurukul Genius UI system.

The design system must support:

- Schools
- Colleges
- Universities
- Training institutes

The UI must feel:

- modern
- premium
- calm
- highly usable
- role-aware
- responsive
- mobile-friendly
- scalable across hundreds of screens

The visual goal is a **dashboard-first, card-driven, high-clarity product experience**.

---

# 1. Design Principles

## 1.1 Product Experience Principles
The UI must emphasize:

- clarity over clutter
- fast daily workflows
- minimal clicks
- strong visual hierarchy
- responsive behavior across devices
- consistency across modules
- role-specific relevance
- subtle motion, not decorative noise

## 1.2 Product Feel
The system should not feel like a legacy ERP.

It should feel like:
- clean SaaS software
- calm operational workspace
- executive dashboard for leadership
- fast mobile tool for teachers and parents

---

# 2. Canonical App Shell

The application must use a consistent shared shell across all pages.

## 2.1 Left Rail / Sidebar
The left rail is the primary navigation structure.

It must support:
- module icons
- active indicator
- collapsed icon mode
- expanded text mode
- logout entry

### Widths
- collapsed rail: `76px`
- expanded rail: `236px`

## 2.2 Top Utility Bar
The top bar must include:
- global search
- notifications bell
- profile switch
- role switch / context switch where relevant
- quick create / primary action

### Height
- header height: `64px`

## 2.3 Content Area
The content area should use:
- card surfaces
- chart panels
- operational tables
- responsive 12-column grid
- generous whitespace

### Layout Constant
- content max width: `1440px`

---

# 3. Layout System

## 3.1 Responsive Breakpoints
Use these breakpoints consistently:

- Desktop: `>=1200px`
- Laptop: `992px - 1199px`
- Tablet: `768px - 991px`
- Mobile: `<768px`

## 3.2 Grid Rules
Use a responsive 12-column grid for dashboards and high-density pages.

Examples:
- KPI row: 4 to 6 compact cards
- analytics + side panel: 8/4 split
- operational queue: full-width list/table
- card mode: 4 columns desktop, 2 columns tablet, 1 column mobile

## 3.3 Standard Screen Zones
Most major screens should follow this structure:

1. Page title + summary
2. Status tabs / counters
3. Filters / search / date range
4. Primary content area
5. Sticky action row or footer where needed

---

# 4. Design Tokens

## 4.1 Color System

### Surfaces
- `--bg-page`: `#F3F4FB`
- `--bg-surface`: `#FFFFFF`
- `--bg-surface-alt`: `#F8FAFF`

### Brand
- `--brand-primary`: `#2E6BFF`
- `--brand-secondary`: `#19B8A6`

### Ink / Text
- `--ink-900`: `#0F172A`
- `--ink-700`: `#334155`
- `--ink-500`: `#64748B`

### Lines / Borders
- `--line-default`: `#E5EAF3`

### Semantic Colors
- `--success`: `#22C55E`
- `--warning`: `#F59E0B`
- `--danger`: `#EF4444`
- `--info`: `#3B82F6`

## 4.2 Attendance / Status Colors
These semantic mappings must remain consistent system-wide.

- Present → Green / `--success`
- Absent → Red / `--danger`
- Late → Orange / `--warning`
- Leave → Blue / `--info`
- Draft / Pending → muted gray-blue
- Approved → success
- Rejected → danger

---

# 5. Typography

## 5.1 Fonts
- Primary UI font: `Plus Jakarta Sans`
- Numeric / KPI font: `Manrope`

## 5.2 Font Size Scale
Use a consistent scale:
- `--fs-12`
- `--fs-14`
- `--fs-16`
- `--fs-18`
- `--fs-20`
- `--fs-24`
- `--fs-32`

## 5.3 Font Weight Scale
- `--fw-500`
- `--fw-600`
- `--fw-700`

## 5.4 Typography Rules
- Page headings should be strong and clear
- KPI numbers should use the numeric font
- Secondary metadata should use muted ink colors
- Avoid too many font sizes on the same screen
- Use strong section titles and muted supporting text

---

# 6. Spacing and Radius

## 6.1 Spacing Scale
Use:
- `4`
- `8`
- `12`
- `16`
- `20`
- `24`
- `32`

This is the standard spacing rhythm.

## 6.2 Radius Scale
- `--radius-sm`: `8px`
- `--radius-md`: `12px`
- `--radius-lg`: `16px`
- `--radius-xl`: `20px`
- `--radius-pill`: `999px`

### Usage Guidance
- inputs/buttons: small to medium radius
- cards: medium to large radius
- modals/drawers: large radius
- chips: pill radius
- avatars: circular

---

# 7. Elevation and Depth

Use depth sparingly and consistently.

## Shadows
- `--shadow-sm`: subtle card shadow
- `--shadow-md`: hover card shadow
- `--shadow-lg`: modal/flyout shadow

## Usage
- cards: shadow-sm
- hoverable cards: transition to shadow-md
- modal/drawer: shadow-lg

The UI should feel elevated but not heavy.

---

# 8. Motion System

Motion must communicate state and hierarchy.

## 8.1 Motion Tokens
- Base transition: `180ms ease-out`
- Drawer/modal open: `220ms ease`

## 8.2 Standard Motion Behaviors
- hover raise: `translateY(-2px)` + shadow-md
- button press: subtle compress
- card hover: small lift only
- drawer open: smooth slide + fade
- modal open: scale/fade
- status change: subtle ring/glow where relevant
- navigation changes: no excessive animation

## 8.3 Rules
- motion must be subtle

---

# 9. Input Normalization Guardrails

Global input normalization must never damage user-authored content.

- `textarea` fields are formatting-sensitive by default.
- Do not collapse multiline content into single-line text.
- Preserve line breaks exactly (except safe newline normalization like CRLF -> LF).
- Auto-title-case / whitespace compaction rules are allowed for targeted single-line inputs only.
- Token helper tools (phonetic/transliteration) must perform token-scoped replacement, not full-field rewrite.
- avoid long or flashy animations
- prioritize responsiveness and clarity
- important state changes may animate
- data-heavy views should not animate excessively

---

# 9. Accessibility Constraints

The system must support practical accessibility for admin-heavy workflows.

## Rules
- minimum contrast: WCAG AA
- minimum touch target: `44x44`
- visible focus style: 2px outline using `--brand-primary`
- keyboard-friendly navigation for major web workflows
- icon-only buttons must have labels/tooltips
- do not rely on color alone to communicate critical state

---

# 10. Shared Component System

## 10.1 KPI Cards
Used on dashboards and summary sections.

### Token
- KPI card min height: `112px`

### Standard Structure
- title
- KPI value
- trend/change indicator
- period label

## 10.2 Entity Cards
Used for students, staff, routes, invoices, etc.

### Token
- Entity card min height: `168px`

### Standard Structure
- header: avatar/icon + name + status chip + overflow menu
- body: 4–6 key fields
- footer: quick metrics + primary/secondary actions

## 10.3 Tables
### Token
- Table row height: `44px`

Rules:
- sticky headers where practical
- row actions on right
- dense but readable
- support status chips and inline actions

## 10.4 Inputs
### Token
- Input height: `40px`

Rules:
- consistent padding
- inline validation
- clear error state
- labels above fields for complex forms

## 10.5 Buttons
### Token
- Primary button height: `40px`

Button types:
- primary
- secondary
- ghost
- destructive

## 10.6 Chips
### Token
- Chip height: `24px`

Use chips for:
- statuses
- role labels
- approval states
- quick metadata

---

# 11. Global UI Patterns

These patterns must appear consistently across major screens.

## 11.1 Utility Bar Pattern
All major pages should include:
- global search
- notifications
- profile access
- quick action where applicable

## 11.2 Status Tabs + Counters
Operational screens should support tabs such as:
- All
- Pending
- Active
- Rejected
- Draft
- Completed

Tabs should include counts.

## 11.3 Sticky Action Row
Important screens should keep primary actions visible.

Examples:
- Create
- Approve
- Publish
- Run
- Save Draft

## 11.4 Standard View Toggle
Where relevant, support:
- Card
- Table
- Gallery
- Calendar
- Focus / Carousel (specialized)

---

# 12. Dashboard System

Dashboards must use a shared visual language.

## 12.1 Dashboard Template

### Row A: KPI Summary
- 4 to 6 compact KPI cards

### Row B: Analytics + Side Panel
- left: chart panel
- right: top items / pending approvals / alerts

### Row C: Operational Queue
- full-width table or card list
- bulk controls
- filters

## 12.2 Role-Aware Dashboard Rules
Dashboards must be role-specific.

Examples:
- Company dashboard: cross-institution KPIs
- Chairman dashboard: overview, finance, workforce, academics, operations
- Teacher dashboard: timetable, attendance queue, homework
- Parent dashboard: dues, attendance, communication, learning feed

---

# 13. Operational List Pattern

Operational list screens must use a common structure.

## Top Section
- title
- status tabs
- counts
- search
- filters
- sort
- date range
- advanced filters

## Content Section
- card mode or table mode
- inline actions
- quick metrics
- status visibility

## Inline Actions
Examples:
- View
- Edit
- Approve
- Reject
- Publish
- Run

---

# 14. Form and Workflow Pattern

Long workflows should follow a consistent form system.

## 14.1 Stepper Layout
Use steppers for:
- admissions
- onboarding
- payroll run
- complex setup flows

## 14.2 Sticky Action Footer
Long forms should use sticky footer actions:
- Save Draft
- Submit
- Approve
- Next
- Back

## 14.3 Validation
- inline validation for fields
- summary error panel for multi-section forms
- do not rely on only toast messages

---

# 15. State Design Requirements

Every major screen must be designed for these states:

- default with data
- loading (skeleton)
- empty state with CTA
- error/retry state
- no-access / read-only state

These are mandatory.

---

# 16. Device-Specific UX Rules

## 16.1 Desktop
- default for dense operations
- dashboards, tables, analytics
- multi-column layout
- advanced filters visible

## 16.2 Tablet
- adaptive card/grid layout
- easier touch spacing
- condensed utility actions
- gallery-style views are encouraged

## 16.3 Mobile
- focus mode
- simplified primary actions
- stacked cards
- fewer visible filters by default
- larger buttons and touch targets

Examples:
- Attendance: carousel/focus mode on mobile
- Parent dashboard: vertical timeline/cards
- Teacher queue: swipe-friendly task cards

---

# 17. Screen-to-Requirement Mapping Rule

Every UI screen must map to requirement IDs and permission codes.

## Mandatory Mapping
Each screen should document:
- functional requirement IDs
- permission codes
- API sources
- refresh behavior
- primary user roles

This is required for wireframe handoff and implementation traceability.

---

# 18. Permission-Aware UI Rules

The UI must reflect permissions clearly.

## Rules
- backend authorization is final
- UI may hide or disable based on access level
- read-only states should be visible and understandable
- mutation buttons should be disabled or removed based on policy
- important denied actions should explain why

---

# 19. Theme and Branding Rules

The UI system must support institution branding.

Configurable areas:
- primary brand color
- logo
- institution name
- selected accent if allowed
- dark/light theme if enabled later

Rules:
- design tokens remain structurally consistent
- institution branding should not break semantics or accessibility

---

# 20. Non-Negotiable UI Rules

All modules must:
- use the shared shell
- use the common color/token system
- support responsive breakpoints
- include loading/empty/error states
- map screens to requirements and permissions
- support accessibility constraints
- use consistent card/table/form patterns
- avoid legacy ERP-style clutter
- prioritize high-frequency workflows

## Phase 84: Wow surfaces

Scope Wow overrides to screen media and `[data-ui-mode="neo"]`. Classic
(`accessible`) and print must not depend on Wow tokens. Light and Dark use
the same layout and actions. Use `--wow-lift` for panels, `--wow-touch` for
controls and `--wow-inset` for fields. Keep focus outlines independent of
shadows and respect reduced motion.

The dashboard selects decorative art using the already-visible lesson or
widget context. Keep the next action understandable without images. List
new local illustrations in `shared/release-web.txt` for packaged clients.
From `api/`, run `npm run test:ui` for workflows and `npm run test:pages`
for the phone and desktop theme matrix.
