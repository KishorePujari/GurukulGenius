# Students Module Workflows

## Workflow 1: Direct Student Admission

1. authorized user opens student create screen
2. system resolves effective field policy (software -> institution -> board)
3. user enters student profile
4. user selects institution/campus/academic mapping
5. user adds parent/guardian details in the same flow
6. user uploads required documents
7. user saves/submits record
8. existing matching parent profiles see the child; use Parent access for secure activation of new accounts
9. student becomes active
10. audit log recorded

---

## Workflow 2: Enquiry to Admission Conversion

1. user opens enquiry record
2. converts enquiry to student admission
3. enquiry values prefill admission form
4. parent details created/linked in same flow
5. student profile generated
6. lifecycle history records enquiry conversion source

---

## Workflow 3: Student Profile Update

1. authorized user opens edit screen
2. system resolves effective field policy
3. updates permitted fields only
4. protected field changes require audit
5. save applied
6. profile updated
7. change logged

---

## Workflow 4: Promotion

1. user opens promotion screen
2. selects academic year transition
3. selects students/class
4. maps next class/section/program
5. validates and executes
6. student academic profile updated
7. promotion history recorded

---

## Workflow 5: Transfer / TC

For an internal campus change use Student Lifecycle > Request transfer. One
pending request per student; the source requester can withdraw. A different
Super Admin reviews the destination placement, balances and credit and approves
or rejects. Approval records source and destination history atomically. It does
not close enrollment or generate a leaving certificate.

Approval also reconciles existing family profiles in the same transaction.
Match active source parent/student roles to current student contacts within
the institution. Retain the source campus for siblings, reuse or create a
family-only destination profile, and invalidate moved or retired sessions.
Never copy employee grants, change passwords or re-enable admin revocations.

For a school exit:

1. authorized user opens transfer/TC workflow
2. selects transfer type
3. captures reason and effective date
4. validates pending obligations if required
5. generates TC/migration output
6. updates lifecycle status
7. records history and audit

---

## Workflow 6: Bulk Import

1. user uploads import file
2. system validates columns + tenant scope + policy constraints
3. duplicate/invalid rows flagged; identical saved records skipped
4. user reviews differences and explicitly approves individual changes
5. valid new records created and approved changes applied atomically
6. import job log stored

---

## Workflow 7: Configure Student Field Policy (Software Baseline)

1. company role opens student field policy (software)
2. updates field rules for one or more fields
3. optionally updates board-aware baseline profile
4. saves baseline policy
5. changes are versioned and audited
6. effective policy recalculation reflects in student create/edit screens

---

## Workflow 8: Configure Student Field Policy (Institution Override)

1. authorized user opens institution override screen
2. system auto-selects institution if only one institution is available
3. user updates allowed override fields
4. saves institution-level policy override
5. changes are audited
6. effective policy recalculation reflects in student create/edit screens for that institution
