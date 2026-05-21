const request = require('supertest');
const { createTestApp, auth } = require('../helpers/app-factory');

describe('HCM batch sync integration', () => {
  let app;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  test('upserts incoming balances and marks missing balances stale', async () => {
    await auth(
      request(app.getHttpServer())
        .post('/api/v1/hcm/balances/batch')
        .send({
          balances: [
            { employeeId: 'emp-1', locationId: 'loc-1', availableDays: 10 },
            { employeeId: 'emp-2', locationId: 'loc-2', availableDays: 8 }
          ]
        })
    ).expect(200);

    const second = await auth(
      request(app.getHttpServer())
        .post('/api/v1/hcm/balances/batch')
        .send({
          balances: [{ employeeId: 'emp-1', locationId: 'loc-1', availableDays: 12, sourceVersion: 2 }]
        })
    ).expect(200);

    expect(second.body.synced).toBe(1);
    expect(second.body.staleMarked).toBe(1);
  });
});
