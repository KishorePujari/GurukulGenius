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
