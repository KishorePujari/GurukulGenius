# Authorization matrix: remaining decisions

Snapshot from the isolated release suite at migration 193: 16,561 of 16,842
protected endpoint-role pairs verified. These 281 pairs still need expected
handler decisions. Gateway checks alone are not handler or ownership checks.
This is not a list of known vulnerabilities or a release approval.

Run `REQUIRE_HANDLER_MATRIX=1 npm run test:release` from `api` for current
results. The strict gate fails while any pair is missing. For each allowed
operation, use valid fixtures and verify persisted effects and applicable
ownership, institution and campus boundaries. Use test doubles for payment
and delivery providers, never live credentials.

| Endpoint | Unverified roles |
| --- | --- |
| `POST /v1/alumni/advance` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `STUDENT`, `SUPER_ADMIN` |
| `POST /v1/alumni/respond` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `STUDENT`, `SUPER_ADMIN` |
| `POST /v1/alumni/verify` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/approve` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/commitYear` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/exit` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/merit` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `FRONT_DESK`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/move` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/offer` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/portal` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `FRONT_DESK`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/previewYear` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/enrollment/publish` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `FRONT_DESK`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/fees/participants` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/publishSpecial` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/review` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/fees/special` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PARENT`, `SUPER_ADMIN` |
| `POST /v1/giving/award` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/certificate` | `CAMPUS_ADMIN`, `CHAIRMAN_FOUNDER`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/giving/check` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/checkout` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/grant` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/invoices` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/payout` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/publish` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/recheck` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/refund` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/students` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/unpublish` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/planning/balance` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/planning/contacted` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/store/accept` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/store/cancel` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/store/dispatch` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/store/distribution/allocate` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/store/distribution/create` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/store/distribution/handover` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN`, `VENDOR` |
| `POST /v1/store/distribution/preview` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/store/distribution/return` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/students/upsert` | `CAMPUS_ADMIN`, `CHAIRMAN_FOUNDER`, `COMPANY_ASSOCIATE`, `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/timetable/generate` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/timetable/publish` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/timetable/recommend` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/timetable/save` | `CAMPUS_ADMIN`, `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/fees/receipts` | `CHAIRMAN_FOUNDER`, `COMPANY_ASSOCIATE`, `FEE_COLLECTOR`, `FRONT_DESK`, `PARENT`, `PRINCIPAL`, `STUDENT` |
| `DELETE /v1/security/capabilities/dependencies/:id` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `DELETE /v1/software-capabilities/dependencies/:id` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/institution/institutions/logo/upload` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/institution/institutions/upsert` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/onboarding/jobs/:id/invitation` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/onboarding/jobs/create` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/security/capabilities/dependencies` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/software-capabilities/dependencies` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/monitoring/compatibility` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/monitoring/releases` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/routing/assignments` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/routing/servers` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/security/capabilities/dependencies/:id` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/security/capabilities/institution` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/security/capabilities/registry` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/security/capabilities/registry/feature` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/security/capabilities/software` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/software-capabilities/dependencies/:id` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/software-capabilities/institution` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/software-capabilities/plan-mappings` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/software-capabilities/registry` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/software-capabilities/registry/feature` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `PUT /v1/software-capabilities/software` | `COMPANY_ASSOCIATE`, `COMPANY_CEO` |
| `POST /v1/fees/accounts/activate` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/approve` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/decline` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/list` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/propose` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/register` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/reject` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/accounts/retire` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/finance/bank` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/finance/close` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/finance/dashboard` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/finance/note` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/refundReview` | `COMPANY_CEO`, `PRINCIPAL`, `SUPER_ADMIN` |
| `POST /v1/giving/approve` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/certify` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/expense` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/paySpend` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/reject` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/retry` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/giving/reviewSpend` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/licenses/billing` | `COMPANY_CEO` |
| `POST /v1/licenses/checkout` | `COMPANY_CEO` |
| `POST /v1/licenses/generate` | `COMPANY_CEO` |
| `POST /v1/licenses/rates` | `COMPANY_CEO` |
| `POST /v1/licenses/save` | `COMPANY_CEO` |
| `POST /v1/store/distribution/vendor` | `COMPANY_CEO`, `SUPER_ADMIN` |
| `POST /v1/fees/collect` | `FEE_COLLECTOR` |
| `POST /v1/fees/request` | `FEE_COLLECTOR`, `PARENT` |
| `POST /v1/family/discussion` | `PARENT`, `TEACHER` |
| `POST /v1/family/file` | `PARENT`, `TEACHER` |
| `POST /v1/family/history` | `PARENT`, `TEACHER` |
| `POST /v1/family/read` | `PARENT`, `TEACHER` |
| `POST /v1/family/send` | `PARENT`, `TEACHER` |
| `POST /v1/fees/check` | `PARENT` |
| `POST /v1/fees/checkout` | `PARENT` |
| `POST /v1/fees/consent` | `PARENT` |
| `POST /v1/fees/decline` | `PARENT` |
| `POST /v1/fees/familyCheckout` | `PARENT` |
| `POST /v1/fees/registrationStatus` | `PARENT` |
| `POST /v1/alumni/apply` | `STUDENT` |
| `POST /v1/alumni/request` | `STUDENT` |
