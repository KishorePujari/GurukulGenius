# Students — API Contracts

Base: `/v1/students`

## Endpoints
- `GET /`
- `GET /lookups`
- `GET /list`
- `POST /upsert`
- `PATCH /archive`
- `PATCH /restore`
- `GET /sensitive`

## Request examples
- `POST /upsert`: `{ token, institutionId, ...studentTabsPayload }`
- `GET /list`: supports institution/campus/search/page/pageSize filters

## Security
- `GET /sensitive` must remain restricted and audited.
