const request = require('supertest');
const { createTestApp, auth } = require('../helpers/app-factory');

describe('Time-Off Microservice E2E', () => {
  let app;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  async function seedBalance(employeeId = 'emp-1', locationId = 'loc-1', availableDays = 10, extra = {}) {
    return auth(
      request(app.getHttpServer())
        .put(`/api/v1/mock-hcm/balances/${employeeId}/${locationId}`)
        .send({ availableDays, ...extra })
    ).expect(200);
  }

  function createRequest(body = {}, idempotencyKey = 'create-key-1') {
    const builder = request(app.getHttpServer())
      .post('/api/v1/time-off-requests')
      .send({
        employeeId: 'emp-1',
        locationId: 'loc-1',
        startDate: '2026-06-01',
        endDate: '2026-06-02',
        requestedDays: 2,
        reason: 'Family',
        ...body
      })
      .set('x-api-key', process.env.API_KEY);

    if (idempotencyKey) {
      builder.set('Idempotency-Key', idempotencyKey);
    }

    return builder;
  }

  test('serves health and Swagger without an API key', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    await request(app.getHttpServer()).get('/docs-json').expect(200);
  });

  test('documents the expected public API surface in OpenAPI', async () => {
    const swagger = await request(app.getHttpServer()).get('/docs-json').expect(200);
    const paths = Object.keys(swagger.body.paths).sort();

    expect(paths).toEqual([
      '/api/v1/balances/{employeeId}/{locationId}',
      '/api/v1/hcm/balances/batch',
      '/api/v1/health',
      '/api/v1/mock-hcm/balances',
      '/api/v1/mock-hcm/balances/{employeeId}/{locationId}',
      '/api/v1/mock-hcm/balances/{employeeId}/{locationId}/adjust',
      '/api/v1/mock-hcm/failure-mode',
      '/api/v1/time-off-requests',
      '/api/v1/time-off-requests/{id}',
      '/api/v1/time-off-requests/{id}/approve',
      '/api/v1/time-off-requests/{id}/cancel',
      '/api/v1/time-off-requests/{id}/reject'
    ]);
  });

  test('requires an API key for protected business routes', async () => {
    await request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1').expect(401);
  });

  test('creates, reads, approves, and reflects balances against HCM', async () => {
    await seedBalance();

    const created = await createRequest().expect(201);
    expect(created.body.status).toBe('PENDING');
    expect(created.body.requestedDays).toBe(2);

    const pendingBalance = await auth(request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1')).expect(200);
    expect(pendingBalance.body.pendingDays).toBe(2);
    expect(pendingBalance.body.spendableDays).toBe(8);

    const approved = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'approve-key-1')
        .send({ managerId: 'mgr-1', reason: 'Coverage confirmed' })
    ).expect(200);

    expect(approved.body.status).toBe('APPROVED');
    expect(approved.body.hcmTransactionId).toMatch(/^hcm_/);

    const afterApproval = await auth(request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1')).expect(200);
    expect(afterApproval.body.availableDays).toBe(8);
    expect(afterApproval.body.pendingDays).toBe(0);
  });

  test('lists and fetches requests with filters', async () => {
    await seedBalance();
    const created = await createRequest({}, 'list-create').expect(201);

    const all = await auth(request(app.getHttpServer()).get('/api/v1/time-off-requests')).expect(200);
    expect(all.body).toHaveLength(1);

    const filtered = await auth(
      request(app.getHttpServer()).get('/api/v1/time-off-requests').query({ employeeId: 'emp-1', status: 'PENDING' })
    ).expect(200);
    expect(filtered.body[0].id).toBe(created.body.id);

    const fetched = await auth(request(app.getHttpServer()).get(`/api/v1/time-off-requests/${created.body.id}`)).expect(200);
    expect(fetched.body.id).toBe(created.body.id);

    await auth(request(app.getHttpServer()).get('/api/v1/time-off-requests/missing')).expect(404);
  });

  test('returns the same request for idempotent create retries and rejects conflicting reuse', async () => {
    await seedBalance();

    const first = await createRequest({}, 'same-create-key').expect(201);
    const replay = await createRequest({}, 'same-create-key').expect(201);
    expect(replay.body.id).toBe(first.body.id);

    await createRequest({ requestedDays: 3 }, 'same-create-key').expect(409);
  });

  test('rejects overlapping active requests', async () => {
    await seedBalance();
    await createRequest({}, 'overlap-1').expect(201);
    await createRequest({ startDate: '2026-06-02', endDate: '2026-06-03' }, 'overlap-2').expect(409);
  });

  test('rejects invalid dimensions and insufficient balances', async () => {
    await seedBalance('emp-bad', 'loc-1', 10, { isValid: false });

    await createRequest({ employeeId: 'emp-bad' }, 'invalid-dim').expect(400);

    await seedBalance('emp-low', 'loc-1', 1);
    await createRequest({ employeeId: 'emp-low', requestedDays: 2 }, 'low-balance').expect(409);
  });

  test('handles rejection and pending balance release', async () => {
    await seedBalance();
    const created = await createRequest({}, 'reject-create').expect(201);

    const rejected = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/reject`)
        .send({ managerId: 'mgr-1', reason: 'No coverage' })
    ).expect(200);

    expect(rejected.body.status).toBe('REJECTED');
    const balance = await auth(request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1')).expect(200);
    expect(balance.body.pendingDays).toBe(0);

    await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/cancel`)
        .send({ actorId: 'emp-1', reason: 'Already rejected' })
    ).expect(409);
  });

  test('cancels pending requests without touching HCM', async () => {
    await seedBalance();
    const created = await createRequest({}, 'cancel-pending-create').expect(201);

    const cancelled = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/cancel`)
        .send({ actorId: 'emp-1', reason: 'Plans changed' })
    ).expect(200);

    expect(cancelled.body.status).toBe('CANCELLED');
    const balance = await auth(request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1')).expect(200);
    expect(balance.body.availableDays).toBe(10);
    expect(balance.body.pendingDays).toBe(0);
  });

  test('cancels approved requests and reverses HCM balance', async () => {
    await seedBalance();
    const created = await createRequest({}, 'cancel-create').expect(201);
    const approved = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'cancel-approve')
        .send({ managerId: 'mgr-1' })
    ).expect(200);

    expect(approved.body.status).toBe('APPROVED');

    const cancelled = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/cancel`)
        .send({ actorId: 'emp-1', reason: 'Plans changed' })
    ).expect(200);

    expect(cancelled.body.status).toBe('CANCELLED');
    const balance = await auth(request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1')).expect(200);
    expect(balance.body.availableDays).toBe(10);
  });

  test('replays idempotent approvals and rejects later duplicate approvals', async () => {
    await seedBalance();
    const created = await createRequest({}, 'approval-replay-create').expect(201);

    const first = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'approval-replay-key')
        .send({ managerId: 'mgr-1' })
    ).expect(200);

    const replay = await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'approval-replay-key')
        .send({ managerId: 'mgr-1' })
    ).expect(200);

    expect(replay.body.id).toBe(first.body.id);

    await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .send({ managerId: 'mgr-2' })
    ).expect(409);
  });

  test('defends against HCM silent success without debit evidence', async () => {
    await seedBalance();
    const created = await createRequest({}, 'silent-create').expect(201);

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/mock-hcm/failure-mode')
        .send({ mode: 'silent_mismatch' })
    ).expect(200);

    await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'silent-approve')
        .send({ managerId: 'mgr-1' })
    ).expect(502);

    const stored = await auth(request(app.getHttpServer()).get(`/api/v1/time-off-requests/${created.body.id}`)).expect(200);
    expect(stored.body.status).toBe('PENDING');
  });

  test('surfaces HCM outage and failed approved cancellation', async () => {
    await seedBalance();

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/mock-hcm/failure-mode')
        .send({ mode: 'unavailable' })
    ).expect(200);

    await auth(request(app.getHttpServer()).get('/api/v1/balances/emp-1/loc-1')).expect(502);

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/mock-hcm/failure-mode')
        .send({ mode: 'normal' })
    ).expect(200);

    const created = await createRequest({}, 'cancel-failure-create').expect(201);
    await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'cancel-failure-approve')
        .send({ managerId: 'mgr-1' })
    ).expect(200);

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/mock-hcm/failure-mode')
        .send({ mode: 'unavailable' })
    ).expect(200);

    await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/cancel`)
        .send({ actorId: 'emp-1' })
    ).expect(502);
  });

  test('reacts to external HCM balance changes before approval', async () => {
    await seedBalance(undefined, undefined, 3);
    const created = await createRequest({ requestedDays: 2 }, 'external-create').expect(201);

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/mock-hcm/balances/emp-1/loc-1/adjust')
        .send({ deltaDays: -2, reason: 'Manual correction' })
    ).expect(200);

    await auth(
      request(app.getHttpServer())
        .post(`/api/v1/time-off-requests/${created.body.id}/approve`)
        .set('Idempotency-Key', 'external-approve')
        .send({ managerId: 'mgr-1' })
    ).expect(409);
  });

  test('exercises mock HCM admin inspection and validation paths', async () => {
    await seedBalance();

    const list = await auth(request(app.getHttpServer()).get('/api/v1/mock-hcm/balances')).expect(200);
    expect(list.body).toHaveLength(1);

    const mode = await auth(request(app.getHttpServer()).get('/api/v1/mock-hcm/failure-mode')).expect(200);
    expect(mode.body.mode).toBe('normal');

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/mock-hcm/balances/missing/loc-1/adjust')
        .send({ deltaDays: 1 })
    ).expect(404);

    await auth(
      request(app.getHttpServer())
        .post('/api/v1/hcm/balances/batch')
        .send({ balances: [] })
    ).expect(400);
  });
});
