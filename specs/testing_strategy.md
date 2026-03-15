# Testing Strategy (Execution-Oriented)

## 1) Functional test layers
- API route validation tests
- Service-level logic tests for tenant and RBAC checks
- UI workflow checks for critical screens

## 2) Mandatory checks per module
- Tenant scoping enforced
- Role visibility + permission enforcement
- Error handling surfaced to user consistently
- Responsive behavior desktop/tablet/mobile

## 3) Priority E2E workflows
- Login + role context switch
- Institution -> campus -> course -> section setup
- Add staff and add student
- Attendance take + review + compliance
- User management and role assignments
- Communication send + report + preference update

## 4) Regression matrix
- Theme/mode variants (Light/Dark, Classic/Wow)
- Sidebar collapsed/expanded
- Desktop/tablet/mobile breakpoints

## 5) Data safety tests
- Sensitive field masking behavior
- Unauthorized access denial
- Cross-institution isolation attempts

## 6) Release gate (minimum)
- API build passes
- Migrations run clean on fresh DB
- Critical workflows smoke-tested manually
