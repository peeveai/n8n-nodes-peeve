# Peeve API notes for this node

Source of truth: https://docs.peeve.ai/api/conventions and the Peeve API reference.

- Base URL `https://api.peeve.ai/v1`. Auth `Authorization: Bearer pv_ut_...` (personal token).
- Envelope: `{ object, data, request_id }`. Lists add `has_more` and `next_cursor`, always present.
- Lists: `limit` up to 200 (over is a 400), `cursor`, `order`, `created_after` / `created_before`.
- Unknown or duplicate query parameters are a 400, so the node never sends empty filters.
- Errors: `{ error: { type, code, message, param? }, request_id }`. An unshipped path answers `404` with code `unknown_endpoint`.
- `GET /v1/analytics/routes` nests its page in `data`: `{ range_days, routes, has_more, next_cursor, truncated }`, 50 rows at most.

## Rollout status (2026-12-13)

Live in production: sessions, leads, meetings (list), usage, satisfaction.

Not live yet, so they answer `unknown_endpoint` until Peeve ships them: `GET /v1/meetings/{id}`, `GET /v1/overview`, `GET /v1/analytics`, `GET /v1/analytics/churn`, `GET /v1/analytics/routes`. The node turns that into "This operation is not available on the Peeve API yet".
