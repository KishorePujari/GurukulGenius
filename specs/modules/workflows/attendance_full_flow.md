# Attendance Full Workflow

Defines end-to-end attendance system behavior.

---

# 1. Configuration

## Settings

Admin configures:

- attendance mode:
  - daily
  - period-wise
  - session-based

- attendance statuses:
  - present
  - absent
  - late
  - leave

- rules:
  - correction window
  - compliance thresholds

---

# 2. Attendance Creation

## Flow

1. teacher opens attendance
2. system loads student list
3. UI modes:
   - table
   - gallery
   - carousel

---

# 3. Marking

- individual marking
- bulk marking:
  - mark all present
  - mark all absent

- visual feedback:
  - green → present
  - red → absent
  - orange → late
  - blue → leave

---

# 4. Submission

- attendance saved
- lock after submission (based on config)

---

# 5. Notifications

- absent → notify parent
- late → optional notification

---

# 6. Review & Correction

- teacher edits within allowed window
- admin override possible

---

# 7. Compliance

- system tracks:
  - missing attendance
  - late marking
  - incomplete classes

---

# 8. AI Integration

- academic risk updated
- low attendance alerts generated

---

# 9. Reports

- daily attendance
- class-wise summary
- student history

---

# Acceptance Criteria

- attendance recorded correctly
- notifications triggered
- AI updated
- reports accurate