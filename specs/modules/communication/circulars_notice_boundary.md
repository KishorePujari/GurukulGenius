# Circulars vs Notice Board vs Communication (Boundary Contract)

## Objective
Prevent functional overlap and duplicate implementation across communication-related modules.

## Module Ownership

### 1. Digital Notice Board (Broadcast / Display)
- One-way institution announcements.
- Examples: holiday list, student achievements, teacher achievements, event highlights.
- No mandatory user action required.
- Primary features:
  - `notice.view`
  - `notice.create`
  - `notice.manage`
  - `notice.publish`
  - `notice.analytics`

### 2. Circulars (Action / Compliance)
- Official communication requiring acknowledgement, consent, poll, or registration response.
- Examples: trip consent, exam rule acknowledgement, workshop poll, paid registration interest.
- Mandatory response/compliance tracking.
- Primary features:
  - `circular.view`
  - `circular.create`
  - `circular.manage`
  - `circular.publish`
  - `circular.acknowledge`
  - `circular.response`
  - `circular.remind`
  - `circular.analytics`

### 3. Communication (Shared Engine / Inbox)
- Shared infrastructure for threads, broadcasts, templates, reminders, delivery logs, channel dispatch, and SOS.
- Circulars and Notice Board may consume this infrastructure but should keep domain-specific APIs and UI separate.
- Primary features:
  - `communication.view`
  - `communication.send`
  - `communication.broadcast.send`
  - `communication.template.manage`
  - `communication.reminder.manage`
  - `communication.preference.manage`
  - `communication.sos.send`

## Navigation Contract

- **Home**
  - `Notice Board` (reader surface)
  - `Circulars` (reader surface)
- **Operations**
  - `Manage Notices`
  - `Manage Circulars`

## API Boundary Rule

- Notice Board endpoints remain under notice domain namespace.
- Circular endpoints remain under circular domain namespace.
- Communication endpoints remain shared and generic (threads, templates, reminders, delivery).
- Circular and Notice handlers may call shared communication delivery services internally.

## Non-Negotiable Rules

1. Do not merge Circulars and Notice Board UI into one page.
2. Do not implement Circular action logic in Notice Board endpoints.
3. All three modules must preserve institution/campus scoping and RBAC enforcement.
4. Any new feature touching these modules must update:
   - capability registry
   - capability-feature mapping
   - RBAC defaults
   - page bindings
   - audit coverage
