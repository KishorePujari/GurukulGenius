# Authorization matrix: no missing handler decisions

The isolated release suite at migration 193 verified 802 protected method/path
pairs across 21 roles: 16,842 decisions, 0 missing. The previous 281 outstanding
pairs now have asserted outcomes. The same run recorded 8,635 separate campus
denial cases and checked 74 capabilities at product, school and campus levels.

From `api`, run `REQUIRE_HANDLER_MATRIX=1 npm run test:release`. Add
`ENDPOINT_REPORT=1` for the individual role, campus and gateway evidence.
Trust the current run over this snapshot. CI requires a handler decision for
every protected pair. Keep the fixture school year (April 2026 through March
2027) and its linked calendar, event and deadline dates current when rolling
the fixtures forward; never suppress a missing decision.

## Interpretation

- One decision means an expected response to a specific authenticated
  scenario. It does not prove every action, state or ownership branch.
  The 50 public, session and callback contracts are outside this count.
- Examples include student placement scope, revoked teacher and vendor
  assignments, family attachment membership, cross-profile graduation
  commits, stale submissions and maker-checker separation.
- The isolated process uses synthetic credentials and intercepts payment
  links. No external settlement, live refund or bank import is performed.
  Finance bank imports verify rejection of a test merchant; reconciliation
  and closing use seeded credits. Giving retry checks maker denial, not
  a successful provider retry. These are not live payment certifications.
- Gateway school selection, handler permissions and record ownership are
  separate controls. Do not infer full ownership coverage from the pair count.
