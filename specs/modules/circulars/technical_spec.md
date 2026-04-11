# Circular Technical Spec

## Core Rules

- acknowledgement records must be immutable
- response mode must match allowed input type
- due date logic must be enforced
- delivery and reminder logs must be auditable
- audience targeting must be deterministic

---

## Response Rules

If response_mode = NONE:
- no response form shown

If response_mode = ACKNOWLEDGE:
- only acknowledgement allowed

If response_mode = YES_NO / CONSENT:
- only one valid answer allowed

If response_mode = SINGLE_SELECT:
- one option only

If response_mode = MULTI_SELECT:
- multiple options allowed

If response_mode = FREE_TEXT:
- text validation rules apply

If response_mode = QUANTITY:
- numeric validation required

---

## Compliance Logic

Compliance status must track:
- delivered
- read
- acknowledged if required
- responded if required
- overdue if due date passed without required action

---

## Security

- circular creation/update requires RBAC
- recipient can only see targeted circulars
- parent/student responses must be scoped to self or ward
- audit log required for all material changes