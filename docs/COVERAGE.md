# Coverage And Test Proof

Run the full verification suite with:

```bash
npm run build
npm run lint
npm test
npm run test:e2e
npm run test:cov
```

Coverage is configured in `package.json` with 90% global thresholds for statements, branches, functions, and lines.

Latest verified coverage:

```text
Statements: 99.62%
Branches:   91.21%
Functions:  100%
Lines:      99.62%
```

## Scenarios Covered

- JavaScript-only source check.
- Swagger document availability.
- Swagger route inventory for all assignment endpoints and mock HCM support endpoints.
- API key enforcement.
- Mock HCM endpoint gating.
- HCM-backed balance lookup.
- Time-off creation with pending balance reservation.
- Idempotent create replay and conflicting key reuse.
- Overlapping active request rejection.
- Invalid employee/location dimensions.
- Insufficient balance at creation.
- Approval with realtime HCM re-check and local balance update.
- Rejection with pending balance release.
- Approved cancellation with HCM reversal.
- HCM silent mismatch detection.
- External HCM balance drift before approval.
- Batch balance sync and stale marking.

After running `npm run test:cov`, the HTML report is available in `coverage/lcov-report/index.html`; the `coverage/` folder is intentionally excluded from the submission zip.
