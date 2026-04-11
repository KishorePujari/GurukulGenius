# Users & RBAC Workflows

## 1. Create User Workflow
1. Create account
2. Add one or more profiles
3. Assign role(s)
4. Activate account
5. Notify user

---

## 2. Add Profile Workflow
1. Open user
2. Add institution/campus context
3. Select role
4. Save profile
5. User can switch into profile

---

## 3. Role Permission Update Workflow
1. Open role matrix
2. Change permission
3. Save
4. Audit change
5. Effective access recalculated
6. If target role is peer/higher, mutation is blocked and shown as read-only in UI

---

## 4. Tenant Override Workflow
1. Select institution
2. Select role
3. Allow/revoke feature
4. Save
5. Override reflected immediately

---

## 5. User Override Workflow
1. Open user detail
2. Add permission override
3. Save
4. Effective permissions preview updated
5. If target account is peer/higher, override is blocked at API and hidden/disabled in picker

---

## 6. Suspend User Workflow
1. Set account inactive
2. Revoke active sessions if required
3. Audit event
4. Hide access in UI/API

---

## 7. Profile Switch Workflow
1. User opens profile switcher
2. Selects role/institution context
3. Session context changes
4. Navigation and permissions recalculate
