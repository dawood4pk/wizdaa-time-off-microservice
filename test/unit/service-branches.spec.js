const {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException
} = require('@nestjs/common');
const { BalancesService } = require('../../src/balances/balances.service');
const { MockHcmClient } = require('../../src/hcm/mock-hcm.client');
const { HcmError } = require('../../src/hcm/hcm.errors');
const { TimeOffService } = require('../../src/time-off/time-off.service');
const { RequestStatus } = require('../../src/time-off/request-status');
const { MockHcmEnabledGuard } = require('../../src/common/mock-hcm-enabled.guard');

describe('defensive service branches', () => {
  function balanceServiceWithRepository(repository) {
    return new BalancesService(
      {
        manager: {
          getRepository: () => repository
        }
      },
      {},
      { record: jest.fn() }
    );
  }

  test('balance pending adjustments reject missing and negative records', async () => {
    const missingService = balanceServiceWithRepository({ findOne: jest.fn().mockResolvedValue(null) });
    await expect(missingService.adjustPending('emp', 'loc', 100)).rejects.toThrow(NotFoundException);

    const repository = {
      findOne: jest.fn().mockResolvedValue({
        employeeId: 'emp',
        locationId: 'loc',
        pendingHundredths: 0
      }),
      save: jest.fn()
    };
    const service = balanceServiceWithRepository(repository);
    await expect(service.adjustPending('emp', 'loc', -100)).rejects.toThrow(ConflictException);
  });

  test('balance replacement rejects missing snapshots and maps raw errors', async () => {
    const service = balanceServiceWithRepository({ findOne: jest.fn().mockResolvedValue(null) });
    await expect(
      service.replaceFromHcmAfterApproval('emp', 'loc', { availableHundredths: 100, sourceVersion: 2 })
    ).rejects.toThrow(NotFoundException);

    const raw = new Error('raw failure');
    expect(service.toHttpException(new HcmError('INSUFFICIENT_BALANCE', 'low'))).toBeInstanceOf(ConflictException);
    expect(service.toHttpException(raw)).toBe(raw);
  });

  test('mock HCM rejects invalid dimensions and insufficient filing balance', async () => {
    const repository = {
      findOne: jest.fn(),
      save: jest.fn()
    };
    const client = new MockHcmClient({
      getRepository: () => repository
    });

    repository.findOne.mockResolvedValueOnce(null);
    await expect(
      client.fileTimeOff({ employeeId: 'emp', locationId: 'loc', requestedHundredths: 100 })
    ).rejects.toMatchObject({ code: 'INVALID_DIMENSIONS' });

    repository.findOne.mockResolvedValueOnce({ employeeId: 'emp', locationId: 'loc', isValid: true, availableHundredths: 50 });
    await expect(
      client.fileTimeOff({ employeeId: 'emp', locationId: 'loc', requestedHundredths: 100 })
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });

    repository.findOne.mockResolvedValueOnce(null);
    await expect(
      client.cancelTimeOff({ employeeId: 'emp', locationId: 'loc', requestedHundredths: 100 })
    ).rejects.toMatchObject({ code: 'INVALID_DIMENSIONS' });

    expect(new HcmError('ANY', 'default status').statusCode).toBe(502);
  });

  function pendingRequest(overrides = {}) {
    return {
      id: 'req-1',
      employeeId: 'emp',
      locationId: 'loc',
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      requestedHundredths: 100,
      status: RequestStatus.PENDING,
      ...overrides
    };
  }

  function timeOffService({ rootRequest, transactionRequest, hcmClient } = {}) {
    const rootRepository = {
      findOne: jest.fn().mockResolvedValue(rootRequest)
    };
    const transactionRepository = {
      findOne: jest.fn().mockResolvedValue(transactionRequest)
    };
    const manager = {
      getRepository: () => transactionRepository
    };
    const dataSource = {
      getRepository: () => rootRepository,
      transaction: jest.fn((callback) => callback(manager))
    };
    const auditService = { record: jest.fn() };
    const balancesService = {
      safeGetHcmBalance: jest.fn().mockResolvedValue({ employeeId: 'emp', locationId: 'loc', availableHundredths: 500, sourceVersion: 1 }),
      adjustPending: jest.fn(),
      replaceFromHcmAfterApproval: jest.fn()
    };
    const idempotencyService = {
      hash: jest.fn().mockReturnValue('hash'),
      findReplay: jest.fn().mockResolvedValue(null),
      store: jest.fn()
    };
    const service = new TimeOffService(
      dataSource,
      balancesService,
      hcmClient || {
        fileTimeOff: jest.fn().mockResolvedValue({ transactionId: 'hcm-1' }),
        getBalance: jest.fn().mockResolvedValue({ employeeId: 'emp', locationId: 'loc', availableHundredths: 400, sourceVersion: 2 })
      },
      auditService,
      idempotencyService
    );

    return { service, auditService };
  }

  test('approval records failed HCM filing and maps to gateway errors', async () => {
    const { service, auditService } = timeOffService({
      rootRequest: pendingRequest(),
      hcmClient: {
        fileTimeOff: jest.fn().mockRejectedValue(new HcmError('HCM_UNAVAILABLE', 'down')),
        getBalance: jest.fn()
      }
    });

    await expect(service.approve('req-1', { managerId: 'mgr-1' })).rejects.toThrow(BadGatewayException);
    expect(auditService.record).toHaveBeenCalledWith(expect.objectContaining({ type: 'HCM_FILE_TIME_OFF', status: 'FAILED' }));
  });

  test('approval detects stale state inside the update transaction', async () => {
    const { service } = timeOffService({
      rootRequest: pendingRequest(),
      transactionRequest: pendingRequest({ status: RequestStatus.APPROVED })
    });

    await expect(service.approve('req-1', { managerId: 'mgr-1' })).rejects.toThrow(ConflictException);
  });

  test('reject and cancel handle missing or non-pending requests', async () => {
    const rejectApproved = timeOffService({
      transactionRequest: pendingRequest({ status: RequestStatus.APPROVED })
    }).service;
    await expect(rejectApproved.reject('req-1', { managerId: 'mgr-1' })).rejects.toThrow(ConflictException);

    const rejectMissing = timeOffService({ transactionRequest: null }).service;
    await expect(rejectMissing.reject('missing', { managerId: 'mgr-1' })).rejects.toThrow(NotFoundException);

    const cancelMissing = timeOffService({ rootRequest: null }).service;
    await expect(cancelMissing.cancel('missing', { actorId: 'emp' })).rejects.toThrow(NotFoundException);
  });

  test('time-off HCM error mapper covers all explicit branches', () => {
    const { service } = timeOffService();

    expect(service.toHttpException(new HcmError('INVALID_DIMENSIONS', 'bad'))).toBeInstanceOf(BadRequestException);
    expect(service.toHttpException(new HcmError('INSUFFICIENT_BALANCE', 'low'))).toBeInstanceOf(ConflictException);
    expect(service.toHttpException(new HcmError('HCM_UNAVAILABLE', 'down'))).toBeInstanceOf(BadGatewayException);

    const raw = new Error('raw');
    expect(service.toHttpException(raw)).toBe(raw);
  });

  test('mock HCM guard hides endpoints when disabled', () => {
    const original = process.env.ENABLE_MOCK_HCM_ENDPOINTS;
    const guard = new MockHcmEnabledGuard();

    process.env.ENABLE_MOCK_HCM_ENDPOINTS = 'true';
    expect(guard.canActivate()).toBe(true);

    process.env.ENABLE_MOCK_HCM_ENDPOINTS = 'false';
    expect(() => guard.canActivate()).toThrow('Mock HCM endpoints are disabled.');

    process.env.ENABLE_MOCK_HCM_ENDPOINTS = original;
  });
});
