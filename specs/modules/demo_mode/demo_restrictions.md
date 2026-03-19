# Demo Restrictions

This document defines the behavior restrictions for demo mode.

The purpose of demo mode is to let users explore the real application experience using preloaded meaningful data, without allowing changes that permanently alter demo tenant data.

Demo mode must feel interactive and real, but it must protect demo data integrity.

---

# Current Enforcement Status

Implemented now:
- Demo session identification exists in client auth context (`isDemo` and demo metadata).
- Demo entry is role-scoped and excludes company roles.
- Persistent in-app banner communicates demo context.

Pending (must be completed for full restriction compliance):
- Server-side write-block middleware/guard across all mutation APIs.
- Standard API response contract for blocked writes:
  - `code: "DEMO_WRITE_BLOCKED"`
  - user-friendly message.
- Consistent frontend handling for blocked writes.

---

# 1. Core Rule

Demo mode uses real application screens and real application flows, but persistence is restricted.

Users may:

- navigate freely
- view meaningful demo data
- interact with forms and controls
- simulate workflows

Users may not:

- permanently save changes
- create destructive changes
- alter demo tenant master data
- send real outbound communications
- trigger irreversible actions

---

# 2. Save Blocking Rule

Any action that would persist data in the demo tenant must be blocked or simulated safely.

Examples:
- save student
- save attendance
- save fee settings
- publish results
- issue library book
- create visitor entry
- send real notification
- save timetable
- update payroll

When a blocked action is triggered, the user should see a clear and premium message.

---

# 3. Recommended Save Message

Suggested standard message:

**Demo Mode**
You’re exploring a live demo environment. Changes are not saved here to keep the demo clean for everyone.

Actions:
- Continue Exploring
- Create My School
- Contact Sales

Tone:
- polite
- reassuring
- premium
- not error-like

Do not show raw technical messages such as:
- forbidden
- unauthorized
- write blocked
- demo database locked

---

# 4. UI Behavior for Blocked Saves

## Preferred Behavior
Let the user fill forms and interact normally.
Only intercept on final save/submit/publish action.

This preserves realism.

## Optional Simulated Success
For selected flows, the system may show a simulated completion preview without persisting anything.

Examples:
- report preview generated
- attendance visual state changed locally
- draft shown as “demo only”

Use this carefully and label it clearly if needed.

---

# 5. Restriction Modes

The platform may support one or more of the following demo restriction modes.

## Mode A: Hard Read-Only
All write actions blocked immediately.

Use when:
- simple safe demo needed
- minimal engineering needed

## Mode B: Interactive Non-Persistent
Users can interact with screens and forms, but save is blocked.

Use when:
- premium product demo desired
- user should feel workflow realism

## Mode C: Local Session Simulation
Changes appear within current session only and reset on refresh/session expiry.

Use when:
- a richer demo is desired
- implementation supports local or temporary state safely

Recommended default:
**Interactive Non-Persistent**

---

# 6. Restricted Action Categories

The following action categories must be restricted in demo mode unless explicitly simulated safely.

## Data Writes
- create
- update
- delete
- bulk update
- import

## Workflow Finalization
- publish
- approve
- finalize
- close
- lock
- promote
- transfer

## External Effects
- SMS send
- email send
- WhatsApp send
- push send
- payment processing
- real report dispatch

## Security-Sensitive Actions
- user creation
- permission changes
- role changes
- policy changes
- institution settings updates

---

# 7. Module-Specific Restriction Examples

## Attendance
- allow marking UI
- block final save
- optionally show “Attendance captured in demo preview only”

## Fees
- allow invoice viewing and fee collection flow exploration
- block actual payment posting
- block reconciliation writes

## Exams
- allow marks entry interaction
- block final save and publication

## Library
- allow browse and issue flow exploration
- block actual circulation record changes

## Visitor Management
- allow QR/pickup flow exploration
- block actual save or create simulated non-persistent records only

## Settings
- allow users to inspect settings screens
- block settings save

---

# 8. Demo Banner Requirement

All demo screens should show a persistent but unobtrusive banner:

**Demo Mode — Explore freely. Changes are not saved.**

Suggested actions in banner:
- Create My School
- Contact Sales

This sets expectation early and reduces frustration at save time.

---

# 9. Backend Enforcement Rule

Restrictions must not rely only on UI.

Backend/API must also enforce demo safety.

Recommended pattern:
- identify demo tenant or demo session via context
- reject or simulate write operations server-side
- return a structured demo-mode response

Example response shape:

{
  "success": false,
  "code": "DEMO_WRITE_BLOCKED",
  "message": "You’re exploring a demo environment. Changes are not saved here."
}

UI must translate this into polished messaging.

---

# 10. Audit and Analytics

The system should still log demo interactions for product analytics.

Track:
- screens viewed
- buttons clicked
- attempted saves
- restricted features opened
- conversion prompt triggers

This helps improve demo quality and sales conversion.

Do not treat demo write attempts as security violations.

---

# 11. Conversion Triggers

Blocked save is a strong conversion moment.

After save-block message, offer:
- Create My School
- Book a Sales Demo
- Continue Exploring

For high-intent users, this is one of the best conversion points.

---

# 12. Non-Negotiable Rules

- demo must use real screens, not fake pages
- demo data must not be permanently modified by public demo users
- save blocking must be enforced in backend and UI
- blocked-save messaging must feel premium, not like an error
- demo banner must clearly set user expectations
