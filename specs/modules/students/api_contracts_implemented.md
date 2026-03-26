# Students — API Contracts Implemented

Base: `/v1/students`

## Implemented endpoints
- `GET /`
- `GET /lookups`
- `GET /list`
- `POST /upsert`
- `PATCH /archive`
- `PATCH /restore`
- `GET /sensitive`

## Current request examples
- `POST /upsert`: `{ token, payload: { ...studentTabsPayload } }`
- `GET /list`: supports institution/campus/search/page/pageSize/isActive/archived

## Security
- `GET /sensitive` requires reason and is audited.

## Not implemented yet
- field policy APIs (`software`, `institution`, `board`, `effective`)
- promotion/transfer/TC/import APIs
- dedicated behavior/documents/health CRUD APIs
