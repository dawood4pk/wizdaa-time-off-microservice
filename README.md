# ExampleHR Time-Off Microservice

Pure JavaScript NestJS implementation for the Wizdaa backend take-home assessment.

Author: Dawood Butt <dawood4pk@gmail.com>  
Repository: https://github.com/dawood4pk/wizdaa-time-off-microservice

The service manages employee time-off requests, keeps per-employee/per-location balances aligned with an HCM source of truth, and includes deterministic mock HCM behavior for local development and regression testing.

## Requirements

- Node.js 24 LTS
- npm 10+
- SQLite, through TypeORM

This project intentionally uses JavaScript source only. There are no `.ts` or `.tsx` files in the submitted source tree.

## Setup

Windows PowerShell:

```powershell
nvm install 24
nvm use 24
npm ci
Copy-Item .env.example .env
npm run start:dev
```

macOS/Linux:

```bash
nvm install
nvm use
npm ci
cp .env.example .env
npm run start:dev
```

The default development API key is:

```text
x-api-key: dev-api-key-change-me
```

## Useful URLs

- Health: `GET http://localhost:3000/api/v1/health`
- Swagger UI: `http://localhost:3000/docs`
- OpenAPI JSON: `http://localhost:3000/docs-json`

## API Inventory

Protected business routes require `x-api-key`.

- `GET /api/v1/balances/:employeeId/:locationId`
- `POST /api/v1/time-off-requests`
- `GET /api/v1/time-off-requests`
- `GET /api/v1/time-off-requests/:id`
- `POST /api/v1/time-off-requests/:id/approve`
- `POST /api/v1/time-off-requests/:id/reject`
- `POST /api/v1/time-off-requests/:id/cancel`
- `POST /api/v1/hcm/balances/batch`

Mock HCM support routes are available when `ENABLE_MOCK_HCM_ENDPOINTS=true`:

- `GET /api/v1/mock-hcm/balances`
- `PUT /api/v1/mock-hcm/balances/:employeeId/:locationId`
- `POST /api/v1/mock-hcm/balances/:employeeId/:locationId/adjust`
- `GET /api/v1/mock-hcm/failure-mode`
- `POST /api/v1/mock-hcm/failure-mode`

## Quick Demo

Seed the HCM source-of-truth balance:

```bash
curl -X PUT http://localhost:3000/api/v1/mock-hcm/balances/emp-1001/nyc \
  -H "x-api-key: dev-api-key-change-me" \
  -H "content-type: application/json" \
  -d '{"availableDays":10}'
```

Create a pending request:

```bash
curl -X POST http://localhost:3000/api/v1/time-off-requests \
  -H "x-api-key: dev-api-key-change-me" \
  -H "Idempotency-Key: demo-create-1" \
  -H "content-type: application/json" \
  -d '{"employeeId":"emp-1001","locationId":"nyc","startDate":"2026-06-10","endDate":"2026-06-11","requestedDays":2,"reason":"Family event"}'
```

Approve the request:

```bash
curl -X POST http://localhost:3000/api/v1/time-off-requests/<request-id>/approve \
  -H "x-api-key: dev-api-key-change-me" \
  -H "Idempotency-Key: demo-approve-1" \
  -H "content-type: application/json" \
  -d '{"managerId":"mgr-44","reason":"Coverage confirmed"}'
```

## Quality Commands

Run all commands with Node 24:

```bash
npm run build
npm run lint
npm test
npm run test:e2e
npm run test:cov
npm audit --omit=dev
```

## Security And Production Notes

- API key authentication protects business, HCM sync, and mock HCM routes.
- Helmet is enabled.
- Joi validation rejects unknown fields and malformed payloads.
- Day values are stored as integer hundredths to avoid floating-point balance drift.
- HCM is treated as the source of truth; approval re-checks HCM and verifies evidence of debit after filing.
- `ENABLE_MOCK_HCM_ENDPOINTS` defaults to enabled for local/test and disabled for production.
- `DB_SYNCHRONIZE` defaults to disabled in production. A production deployment should use explicit migrations.
- `CORS_ORIGIN=*` is rejected in production.
- No secrets are committed; `.env.example` contains development values only.

## Submission Checklist

```bash
npm ci
npm run build
npm run lint
npm test
npm run test:e2e
npm run test:cov
npm audit --omit=dev
npm run zip
```

The generated `submission.zip` excludes `node_modules`, coverage output, SQLite files, logs, and local secrets.

See [docs/TRD.md](docs/TRD.md) for the technical requirement document and [docs/COVERAGE.md](docs/COVERAGE.md) for test strategy and coverage proof.
