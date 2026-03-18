# Staff HR Module Technical Spec

## Backend Surface

Recommended route groups:
- hr-staff.ts
- payroll.ts (if split later; may remain under hr-staff initially)

Service areas:
- staff master
- recruitment
- documents/compliance
- leave linkage
- payroll configuration
- payroll profiles and overrides
- payroll processing
- tax management
- appraisals
- separation workflows

## Technical Rules

- staff data must be institution scoped
- payroll and tax data must be stored in dedicated protected tables
- institution-level payroll defaults must be resolvable into individual staff payroll profile
- per-person overrides must be tracked and auditable
- payroll transactions must be immutable once run/published, with correction via explicit follow-up records
- tax proof workflows must be financial-year aware
- appraisal history must not be overwritten destructively

## Performance Notes

- staff list and search should use indexed fields (employee code, campus, department, designation, status)
- payroll dashboards should use summary/cache tables where useful
- payroll runs should support asynchronous processing for large staff sets
- proof and document lists should be paginated