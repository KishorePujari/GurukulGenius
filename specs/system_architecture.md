# Gurukul Genius System Architecture (Current)

## 1) Architecture Pattern
The platform follows a multi-tenant API + web shell architecture with clear service boundaries:
- Web app (`web/`) as client shell + module pages
- API (`api/src/routes`) thin routing layer
- Service layer (`api/src/services`) business logic
- PostgreSQL with migration-led schema (`api/sql/migrations`)

## 2) Request Flow (current implementation)
Client page
-> `shell.js` token/context bootstrap
-> API route (`/v1/...`)
-> service authorization (token + tenant scope)
-> SQL queries filtered by institution/campus constraints
-> JSON response

## 3) Backend Layers
- Route handlers: validation + orchestration
- Services: RBAC checks, tenant scope resolution, operation rules
- SQL access via pooled PostgreSQL client
- Migration-first schema evolution

## 4) Tenant Isolation Model
- Token determines principal and allowed scope.
- Services resolve institution access before data queries.
- Company roles may span institutions.
- Institution/campus roles constrained to allowed contexts.

## 5) Security Controls (current)
- Token-based session validation
- RBAC checks in route/service flows
- Sensitive-access audit screens and logs
- Masking/encryption support in specific student/staff sensitive fields

## 6) Modules in API Route Layer
Current route modules:
- auth, academics, attendance, institution, masters, students, hr-staff, notifications, templates, recipient-preferences, dashboard, fees, transport, security, support, bot

## 7) Web Composition Model
- Shared app shell (`shell.js`, `styles.css`) for layout/nav/top-actions/theme modes
- Page-specific scripts per module screen
- Reusable attendance and module helper scripts where available

## 8) Extensibility Model
- New domain behavior should add migration + service + route + screen.
- Shared shell/navigation should be updated centrally, not per page.
- Capabilities/RBAC catalog should be updated for each new functional feature.
