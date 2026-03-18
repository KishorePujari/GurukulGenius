# Master Data Workflows

---

# Create Master Value

Actor:

Authorized role

Steps:

1. User opens master catalog.
2. Selects master type.
3. Clicks create value.
4. Enters code and name.
5. System validates uniqueness.
6. Value saved.
7. Audit log recorded.

---

# Update Master Value

Actor:

Authorized role

Steps:

1. User edits existing value.
2. Changes allowed fields.
3. System validates constraints.
4. Update applied.
5. Audit recorded.

---

# Activate / Deactivate Master

Actors:

Authorized role

Rules:

Inactive values cannot appear in new forms.

Historical records must still resolve inactive values.

---

# Platform Override Workflow

Hybrid masters allow override.

Steps:

1. Institution creates override value.
2. Override linked to institution.
3. Platform default remains unchanged.