# Role Visibility Matrix Draft

Status: **Draft**

Purpose: Final authority for which main headings and children are visible to each role family.

Legend:
- `Y` = visible
- `N` = hidden
- `C` = conditional by capability/feature flag

---

## A. Main heading visibility

| Role | Platform Settings | Settings | Insights | My Space |
|---|---:|---:|---:|---:|
| COMPANY_CEO | Y | Y | Y | Y |
| COMPANY_ASSOCIATE | Y | Y | Y | Y |
| CHAIRMAN_FOUNDER | N | Y | Y | Y |
| SUPER_ADMIN | N | Y | Y | Y |
| CAMPUS_ADMIN | N | Y | Y | Y |
| PRINCIPAL | N | Y | Y | Y |
| TEACHER | N | C | C | Y |
| PARENT | N | C | C | Y |
| STUDENT | N | C | C | Y |
| HR_ADMIN | N | Y | Y | Y |
| FEE_COLLECTOR | N | C | C | Y |

Editable notes:
- [ ] Confirm if company roles should see full `Settings` or a limited set
- [ ] Confirm if parent/student should only see My Space + limited Insights

---

## B. Platform Settings child visibility

| Item | COMPANY_CEO | COMPANY_ASSOCIATE | Institution Roles |
|---|---:|---:|---:|
| Software Capabilities | Y | Y | N |
| Institution Mgmt | Y | Y | N |
| Campus Mgmt | Y | Y | N |
| Institution Overrides | Y | Y | N |
| Class Roles (Software) | Y | Y | N |
| Master Data | Y | Y | N |

Editable notes:
- [ ] Add role-level exceptions if any

---

## C. Settings child visibility (initial draft)

| Item | CHAIRMAN_FOUNDER | SUPER_ADMIN | CAMPUS_ADMIN | PRINCIPAL | TEACHER |
|---|---:|---:|---:|---:|---:|
| Students | Y | Y | Y | Y | C |
| Staff Management | Y | Y | Y | C | N |
| HR Settings | C | C | N | N | N |
| Users | Y | Y | C | N | N |
| User Overrides | C | C | N | N | N |
| Role Access (RBAC - Institution) | Y | Y | C | N | N |
| Courses | Y | Y | C | C | N |
| Subjects | Y | Y | C | C | N |
| Attendance Policy | Y | Y | C | C | N |
| Leave Policy | Y | Y | C | C | N |

Editable notes:
- [ ] Replace `C` with explicit policy conditions
- [ ] Add parent/student-specific rows if needed

---

## D. Finalization checklist

- [ ] Every page has at least one role with access
- [ ] No page appears for roles without backend permission
- [ ] UI visibility and API permission are aligned
- [ ] Feature flags are reflected in visibility rules
