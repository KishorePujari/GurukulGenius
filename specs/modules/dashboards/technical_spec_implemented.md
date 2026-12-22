# Dashboard & Insights Module — Technical Spec

## Backend routes
- `dashboard.ts`
- attendance report/compliance APIs under `attendance.ts`

## Data strategy
- Dashboard uses aggregated slices from module APIs.
- Should favor summary endpoints over heavy joins for page load.

## Performance intent
- Fast initial paint with lightweight summary cards.
- Defer deep tables/charts until context filters are available.

## Executive Dashboard (Phase 29)
- Migration 134 adds EXECUTIVE_DASHBOARD and dashboard.executive.view. Leadership only; company associates require an explicit grant. Source permissions and product, institution and campus switches are independent.
- executive.html uses bearer POST /v1/executive/schools and /v1/executive/report with institutionId and optional yearId and campusId. Defaults: current academic year and permitted active campuses. Select a campus name to drill down. Unauthorized scopes return 403.
- Reports audit EXECUTIVE_SUMMARY. Aggregate rows only, cached in process for 60 seconds by institution, period and per-source campus sets. A missing source on any selected campus suppresses that total, not authorized campus rows.
- students.view or students.manage: active year mappings, distinct per campus/student. Monthly admissions use earliest mapped admission in the year cohort, through the current month (maximum 36 months).
- exams.report: published pass/fail results with percentages, weighted per result, not per campus. No results is distinct from zero passes.
- fees.report.view: paid and open amounts for noncancelled year invoices; overdue means positive balance past plan due date in India. fees.books.view with book leadership access: operating journal by academic year dates, including unassigned costs only for all active campuses. Monetary API values are paise strings.
- Follow-up rules: positive arrears, pass rate below 80 percent, or negative operating result. These prompts do not send messages or modify source records.
- Verify with tests/executive.test.ts, scripts/check-people-import.ts (rollback fixtures) and scripts/check-executive-ui.cjs (mocked Chrome).

## Advanced BI (Phase 30)
- Report adds previous (latest earlier non-overlapping active academic year with dates, same campus and permission scope), forecast, targets and canManage. Deltas are recorded year totals, not matched year-to-date periods. Pass rate change uses percentage points.
- Migration 135 adds executive_targets. POST /v1/executive/target with institutionId, campusId, yearId, metric and integer goal (null clears) returns the updated single-campus report. Requires dashboard.targets.manage plus dashboard and metric access. Default editors: CEO, chairman founder and super admin. Each edit records EXECUTIVE_TARGET.
- Goals are minimum admissions, minimum passRate (whole percent), maximum overdue and minimum net (both paise, UI in INR). Unset pass rates use the existing 80% advisory threshold. Missing exam, invoice or journal activity is not target attainment.
- Next full month estimate: trailing mean of the last three consecutive complete calendar months within the selected academic year, excluding the current month. No extrapolation beyond year end, no seasonality adjustment. Suppress sources without activity or permission.
- Executive summary is generated automatically on report load, not delivered externally. CSV and print/PDF use only the currently rendered report scope. Check the exported file for prior year, target status and absence of restricted figures.

## Scheduled management reporting (Phase 31)
- Migration 136: opt in under Executive Dashboard > My scheduled reports and alerts. POST /v1/executive/schedule with report filters plus cadence (off/daily/weekly), hour (0-23 IST), weekday (0 Sunday through 6 Saturday), alerts (boolean). Only the authenticated profile's own institution with dashboard and inbox access. Set cadence off and alerts false to stop.
- Settings are per institution/profile, independently of screen filters. Each run revalidates active account, roles, school, authorized campuses, source permissions and EXECUTIVE_REPORT notification policy. Uses the current academic year. No saved session tokens.
- notifications:worker polls due rows every minute using skip-locked transactions. Hourly local checks, same-day digest catch-up only. Errors roll back any inbox/queue changes and retry after ten minutes. Last status, last check and last digest are visible on the schedule. Queued does not mean device delivery.
- Warnings: within 10% on the safe side of a nonzero threshold; admissions behind annual linear pace before year end. Breach: above overdue cap or below minimum; missing source data does not trigger. Only new risks and escalations notify, grouped with any due digest. Recovery rearms alerts.
- Verify in the inbox and notification delivery queue. Expect a single thread per run, no amounts or student identifiers, and push only for registered devices. Financial details and individual campus reports stay on the dashboard.

## Executive intelligence (Phase 32)
- Migration 137 adds EXECUTIVE_INTELLIGENCE and dashboard.intelligence.view. The report's analysis is null without dashboard access to intelligence or any eligible campus. Existing source permissions and feature flags gate each input separately. No raw student data or external model calls. Aggregate history cache: 60 seconds, keyed by institution, campuses and years.
- Executive Dashboard shows ranked High, Review and Plan cards with campus drilldown, evidence and a suggested action. Recommendations use role, local observations and configured goals. CSV includes all cards. Scheduled digests flag high priorities without financial amounts. No automatic decisions.
- Campus enrollment forecasts use 4-7 consecutive completed active academic years of distinct mapped students, predicting the open year or the year following a selected closed year. Counts missing for a campus break its series. These are not predictions of the number of new admissions.
- Operating forecasts use the last 5-10 consecutive posted whole months in the selected year, skipping the current month and projecting one full month ahead. Negative forecasts are high priority; positive projections within historical error are flagged for review. Central costs are excluded. Overdue exposure is observed, not a predicted default probability.
- Local Theil-Sen regression uses median pairwise slope and median intercept. Error is rolling-origin mean absolute error at the same horizon, starting with three training observations. Few backtests, seasonal intakes and delayed postings limit reliability. The three-month baseline remains a separate benchmark.
- Admission and expense anomalies compare the latest completed month to at least four preceding months, requiring a deviation greater than both 25% of the absolute median and 4.45 median absolute deviations. Admissions also require a difference of at least three. Verify unusual entries before taking action.
- Tests: executive-intelligence.test.ts covers missing periods, trend outliers, backtests and campus isolation. check-people-import.ts exercises access and feature gates; check-executive-ui.cjs verifies mobile/desktop rendering and restricted exports.

## Strategic planning (Phase 33)
- Migration 138 adds STRATEGIC_PLANNING and dashboard.planning.simulate. Also requires dashboard access and enrollment visibility at the selected campus. Budget inputs require books access. No salary, personnel or individual student records are queried.
- Executive Dashboard > Strategic planning. Compare A and B from one campus and academic year. POST /v1/executive/simulate with institutionId, campusId, yearId, horizon (1-5), seats, teachers, support and two scenarios. Server derives the enrollment baseline. Inputs and results are temporary; export CSV to retain. Record an audit event without costs.
- Each year: retain a percentage of enrolled students, add compounded new intake demand, cap at available seats. Unplaced demand does not roll over. Expansion seats open once at the beginning of the chosen year. Required staff round up independently. Hire only to fill gaps, keep existing and prior hires on payroll.
- Optional budgets use annual whole INR assumptions. Receipts use enrolled seats only. Deduct payroll, per-student and fixed costs, incremental operating costs from opening, and one-time construction cost in the opening year for cumulative cash. No inflation, financing, tax, depreciation or discounting. These are planning scenarios, not accounting entries.
- Verify scope denial, zero demand, seat shortages, hiring carry-forward, one-time costs, permission changes, input validation, mobile comparisons and CSV export.
