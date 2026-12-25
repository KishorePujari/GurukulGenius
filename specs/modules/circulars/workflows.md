# Circular Workflows

## 1. Create Circular
- admin/teacher creates circular
- selects circular type
- sets audience
- sets deadline and response requirements
- publishes

---

## 2. Delivery
- system resolves audience
- sends via configured channels
- logs delivery

---

## 3. Read Tracking
- recipient opens circular
- system records read event
- compliance updated

---

## 4. Acknowledgement Flow
- recipient clicks acknowledge
- acknowledgement stored immutably
- compliance updated

---

## 5. Consent Flow
Example: trip participation

- parent opens circular
- chooses Yes / No
- optional note
- response saved
- summary updated

---

## 6. Poll Flow
Example: workshop choice

- user selects one or more options
- response saved
- analytics updated

---

## 7. Registration Flow
Example: class photo for ₹100

- parent indicates interest
- optional quantity entered
- response saved
- optional downstream charge creation triggered later

---

## 8. Reminder Flow
- identify pending users
- send reminders before/after due date
- log reminder event

---

## 9. Compliance Monitoring
- dashboard identifies:
  - unread
  - unacknowledged
  - no response
  - overdue

---

## 10. Archive / Expiry
- closed or expired circular archived
- response and audit history retained

### MVP-02: offline reading

Provision a bounded text preview of published circulars for the active school,
campus and recipient. Apply revision and removal manifests on refresh. Reading
saved text does not acknowledge a circular or submit consent. Require online
access for responses and full content.
