# 04 Multi-Tenant and Access

## Hierarchy
Company -> Institution -> Campus -> Department / Program / Unit -> Course / Class / Batch -> Section / Group

## Access Model
- RBAC baseline
- institution override
- user override
- feature flag gate
- final effective access

## Principles
- company roles can cross institutions
- institution roles stay inside institution
- campus roles stay inside campus scope when applicable
- all queries on tenant tables must include institution filters
- API authorization is always final

## Required Role Families
### Company
- COMPANY_CEO
- COMPANY_ASSOCIATE

### Institution Leadership
- CHAIRMAN_FOUNDER
- SUPER_ADMIN
- CAMPUS_ADMIN
- PRINCIPAL

### Academic
- TEACHER
- STUDENT
- PARENT
- COUNSELOR
- PLACEMENT_OFFICER
- RESEARCH_COORDINATOR

### Operations
- FEE_COLLECTOR
- HR_ADMIN
- LIBRARIAN
- SECURITY
- DRIVER
- HOSTEL_WARDEN
- ATTENDANT
- STORE_MANAGER
- HEALTH_OFFICER
