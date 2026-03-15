# Master Data — API Contracts

Base: `/v1/masters`

## Endpoints
- `GET /`
- `GET /catalog` (type, search, page, pageSize, institutionId as applicable)
- `POST /catalog/upsert`
- `GET /roles/options`
- `GET /roles`

## Typical catalog request
`GET /catalog?type=boards&page=1&pageSize=20&token=...`

## Typical upsert request
`POST /catalog/upsert` with `{ token, type, ...entityFields }`

## Notes
- Some catalogs are software-level; some are institution-level.
