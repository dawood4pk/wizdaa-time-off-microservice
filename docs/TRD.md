# Technical Requirement Document: Time-Off Microservice

## Summary

ExampleHR needs a backend service that manages time-off request lifecycle while keeping balances aligned with an external HCM system. The HCM is the employment-data source of truth, but ExampleHR must provide fast feedback to employees and reliable approvals for managers.

This solution uses a pure JavaScript NestJS REST service with SQLite, TypeORM EntitySchema models, Swagger documentation, a mock HCM adapter, and regression tests covering business rules and integration failures.

Repository: https://github.com/dawood4pk/wizdaa-time-off-microservice  
Author: Dawood Butt <dawood4pk@gmail.com>

## Requirements And Challenges

- Balances are maintained per employee and location.
- HCM can change balances outside ExampleHR through events like annual refreshes or work anniversary bonuses.
- HCM provides realtime balance APIs and batch balance corpus sync.
- HCM usually rejects invalid dimensions and insufficient balances, but the service must be defensive when that guarantee fails.
- Managers should approve only requests that are still valid at the time of approval.
- The test suite should prove the system guards against future regressions.

## Architecture

The application is organized around clear boundaries:

- Controllers handle HTTP routing, Swagger metadata, and request extraction only.
- Services own business rules, lifecycle transitions, idempotency, and defensive HCM checks.
- TypeORM EntitySchema models keep persistence JavaScript-only without decorators.
- `HCM_CLIENT` is an injectable port. The default adapter is `MockHcmClient`, which simulates realtime reads, filings, cancellations, external balance changes, invalid dimensions, insufficient balance, outages, and silent mismatches.
- `AuditService` records HCM reads, filings, cancellations, batch syncs, and key lifecycle events.

Core data tables:

- `balances`: local HCM snapshot with pending reservations and stale marker.
- `time_off_requests`: request lifecycle state and HCM transaction reference.
- `hcm_sync_events`: audit trail for sync and lifecycle operations.
- `idempotency_records`: duplicate-protection records for create/approve flows.
- `mock_hcm_balances`: mock source-of-truth balances for tests and local demos.

## Key Decisions

- REST was chosen over GraphQL because Swagger makes the solution faster to review and test.
- JavaScript was chosen over TypeScript to match the submission email exactly.
- Day balances are stored as integer hundredths. This supports partial days while avoiding floating point drift.
- Local pending reservations are tracked separately from HCM available balance. This blocks overlapping or overbooked pending requests before manager approval.
- Approval always performs a realtime HCM read before filing. After HCM accepts the filing, the service reads HCM again and requires evidence of change through either a lower balance or advanced source version.
- Batch sync marks missing balances stale rather than deleting them, preserving auditability and avoiding destructive surprises.
- Protected routes use `x-api-key`; health and Swagger remain public for operations and review.
- Mock HCM endpoints are available for local development and tests, but are disabled by default in production.

## Alternatives Considered

- GraphQL: flexible, but adds review overhead for a small resource lifecycle.
- Floating point day amounts: simpler at first, but risky for repeated balance math.
- Trusting local balances during approval: faster, but unsafe because HCM can change independently.
- Deleting balances missing from a batch: clean-looking, but dangerous when HCM batches are partial, delayed, or malformed.
- Real external HCM service in tests: realistic, but brittle for a take-home assessment. The mock HCM adapter gives deterministic coverage of failure modes.

## Failure Modes

- Invalid HCM dimensions return `400` and do not create or approve requests.
- Insufficient HCM balance returns `409`.
- HCM outage returns `502`.
- HCM silent success without debit evidence returns `502` and leaves the request pending.
- Duplicate idempotency keys with different payloads return `409`.
- Duplicate approval without idempotent replay returns `409` because only pending requests can be approved.
- Rejected or cancelled requests cannot be cancelled again.

## Security

- API key guard protects business, HCM sync, and mock HCM routes.
- Helmet is enabled.
- Request payloads are validated with Joi and reject unknown fields.
- Environment variables are validated at startup.
- `ENABLE_MOCK_HCM_ENDPOINTS` defaults to `false` in production.
- `DB_SYNCHRONIZE` defaults to `false` in production so schema changes can be handled through explicit migrations in a real deployment.
- `CORS_ORIGIN=*` is rejected in production.
- No secrets are committed; `.env.example` contains a development-only API key.
- Swagger documents protected routes with the `x-api-key` security scheme.

## Testing Strategy

The suite focuses on regression protection rather than only happy paths:

- Unit tests cover balance math, validation, stable hashing, and date handling.
- Integration tests cover SQLite-backed batch sync and stale marking.
- E2E tests use the real NestJS app, in-memory SQLite, Swagger, guards, controllers, services, and mock HCM.
- E2E scenarios include create, read, approve, reject, cancel, invalid dimensions, insufficient balance, duplicate idempotency keys, overlapping requests, HCM silent mismatch, and external balance drift.
- Route inventory tests assert that Swagger exposes the expected assignment endpoints and mock HCM support endpoints.

Target coverage is 90%+ for statements, branches, functions, and lines.
