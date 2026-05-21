const {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
  NotFoundException
} = require('@nestjs/common');
const { DataSource } = require('typeorm');
const { randomUUID } = require('crypto');
const { daysToHundredths, hundredthsToDays } = require('../common/day-value');
const {
  validate,
  createTimeOffRequestSchema,
  decisionSchema,
  cancellationSchema,
  validateDateRange
} = require('../common/validation');
const { AuditService } = require('../common/audit.service');
const { IdempotencyService } = require('../common/idempotency.service');
const { BalancesService } = require('../balances/balances.service');
const { HCM_CLIENT } = require('../hcm/hcm.tokens');
const { HcmError } = require('../hcm/hcm.errors');
const { RequestStatus, ACTIVE_REQUEST_STATUSES } = require('./request-status');

class TimeOffService {
  constructor(dataSource, balancesService, hcmClient, auditService, idempotencyService) {
    this.dataSource = dataSource;
    this.balancesService = balancesService;
    this.hcmClient = hcmClient;
    this.auditService = auditService;
    this.idempotencyService = idempotencyService;
  }

  async create(rawBody, idempotencyKey) {
    const body = validate(createTimeOffRequestSchema, rawBody, 'time-off request');
    validateDateRange(body.startDate, body.endDate);

    const requestedHundredths = daysToHundredths(body.requestedDays, 'requestedDays');
    const scope = 'POST:/api/v1/time-off-requests';
    const requestHash = this.idempotencyService.hash({ body });
    const replay = await this.idempotencyService.findReplay(idempotencyKey, scope, requestHash);

    if (replay) {
      return replay;
    }

    const hcmBalance = await this.balancesService.safeGetHcmBalance(body.employeeId, body.locationId);

    const response = await this.dataSource.transaction(async (manager) => {
      const requestRepository = manager.getRepository('TimeOffRequest');
      const balance = await this.balancesService.upsertFromHcmBalance(hcmBalance, manager);
      this.balancesService.assertCanReserve(balance, requestedHundredths);
      await this.assertNoOverlap(requestRepository, body.employeeId, body.startDate, body.endDate);

      balance.pendingHundredths += requestedHundredths;
      await manager.getRepository('Balance').save(balance);

      const request = await requestRepository.save({
        id: randomUUID(),
        employeeId: body.employeeId,
        locationId: body.locationId,
        startDate: body.startDate,
        endDate: body.endDate,
        requestedHundredths,
        status: RequestStatus.PENDING,
        reason: body.reason || null,
        idempotencyKey: idempotencyKey || null
      });

      const dto = this.toRequestDto(request);
      await this.idempotencyService.store(idempotencyKey, scope, requestHash, 'TimeOffRequest', request.id, dto, manager);
      return dto;
    });

    await this.auditService.record({
      type: 'TIME_OFF_CREATED',
      employeeId: response.employeeId,
      locationId: response.locationId,
      status: 'SUCCESS',
      payload: response
    });

    return response;
  }

  async list(query = {}) {
    const repository = this.requestRepository();
    const where = {};

    if (query.employeeId) {
      where.employeeId = query.employeeId;
    }

    if (query.status) {
      where.status = query.status;
    }

    const records = await repository.find({
      where,
      order: {
        createdAt: 'DESC'
      }
    });

    return records.map((record) => this.toRequestDto(record));
  }

  async getById(id) {
    const request = await this.requestRepository().findOne({ where: { id } });

    if (!request) {
      throw new NotFoundException('Time-off request was not found.');
    }

    return this.toRequestDto(request);
  }

  async approve(id, rawBody, idempotencyKey) {
    const body = validate(decisionSchema, rawBody, 'approval decision');
    const scope = `POST:/api/v1/time-off-requests/${id}/approve`;
    const requestHash = this.idempotencyService.hash({ id, body });
    const replay = await this.idempotencyService.findReplay(idempotencyKey, scope, requestHash);

    if (replay) {
      return replay;
    }

    const request = await this.loadPendingRequest(id);
    const hcmBefore = await this.balancesService.safeGetHcmBalance(request.employeeId, request.locationId);

    if (hcmBefore.availableHundredths < request.requestedHundredths) {
      throw new ConflictException('HCM balance is no longer sufficient for approval.');
    }

    let filed;
    let hcmAfter;

    try {
      filed = await this.hcmClient.fileTimeOff({
        requestId: request.id,
        employeeId: request.employeeId,
        locationId: request.locationId,
        requestedHundredths: request.requestedHundredths,
        startDate: request.startDate,
        endDate: request.endDate
      });
      hcmAfter = await this.hcmClient.getBalance(request.employeeId, request.locationId);
    } catch (error) {
      await this.auditService.record({
        type: 'HCM_FILE_TIME_OFF',
        employeeId: request.employeeId,
        locationId: request.locationId,
        status: 'FAILED',
        message: error.message
      });
      throw this.toHttpException(error);
    }

    this.assertHcmAppliedDebit(request, hcmBefore, hcmAfter);

    const response = await this.dataSource.transaction(async (manager) => {
      const requestRepository = manager.getRepository('TimeOffRequest');
      const freshRequest = await requestRepository.findOne({ where: { id } });

      if (!freshRequest || freshRequest.status !== RequestStatus.PENDING) {
        throw new ConflictException('Only pending requests can be approved.');
      }

      freshRequest.status = RequestStatus.APPROVED;
      freshRequest.managerId = body.managerId;
      freshRequest.decisionReason = body.reason || null;
      freshRequest.hcmTransactionId = filed.transactionId;
      freshRequest.decidedAt = new Date();

      await this.balancesService.adjustPending(freshRequest.employeeId, freshRequest.locationId, -freshRequest.requestedHundredths, manager);
      await this.balancesService.replaceFromHcmAfterApproval(freshRequest.employeeId, freshRequest.locationId, hcmAfter, manager);
      const saved = await requestRepository.save(freshRequest);
      const dto = this.toRequestDto(saved);
      await this.idempotencyService.store(idempotencyKey, scope, requestHash, 'TimeOffRequest', saved.id, dto, manager);
      return dto;
    });

    await this.auditService.record({
      type: 'HCM_FILE_TIME_OFF',
      employeeId: request.employeeId,
      locationId: request.locationId,
      status: 'SUCCESS',
      payload: {
        requestId: request.id,
        transactionId: filed.transactionId
      }
    });

    return response;
  }

  async reject(id, rawBody) {
    const body = validate(decisionSchema, rawBody, 'rejection decision');

    const response = await this.dataSource.transaction(async (manager) => {
      const requestRepository = manager.getRepository('TimeOffRequest');
      const request = await this.loadRequestForUpdate(id, requestRepository);

      if (request.status !== RequestStatus.PENDING) {
        throw new ConflictException('Only pending requests can be rejected.');
      }

      request.status = RequestStatus.REJECTED;
      request.managerId = body.managerId;
      request.decisionReason = body.reason || null;
      request.decidedAt = new Date();

      await this.balancesService.adjustPending(request.employeeId, request.locationId, -request.requestedHundredths, manager);
      return this.toRequestDto(await requestRepository.save(request));
    });

    await this.auditService.record({
      type: 'TIME_OFF_REJECTED',
      employeeId: response.employeeId,
      locationId: response.locationId,
      status: 'SUCCESS',
      payload: response
    });

    return response;
  }

  async cancel(id, rawBody) {
    const body = validate(cancellationSchema, rawBody, 'cancellation request');
    const request = await this.loadRequest(id);

    if (request.status === RequestStatus.REJECTED || request.status === RequestStatus.CANCELLED) {
      throw new ConflictException('Rejected or already cancelled requests cannot be cancelled.');
    }

    let hcmCancellation = null;
    let hcmAfter = null;

    if (request.status === RequestStatus.APPROVED) {
      try {
        hcmCancellation = await this.hcmClient.cancelTimeOff({
          requestId: request.id,
          transactionId: request.hcmTransactionId,
          employeeId: request.employeeId,
          locationId: request.locationId,
          requestedHundredths: request.requestedHundredths
        });
        hcmAfter = await this.hcmClient.getBalance(request.employeeId, request.locationId);
      } catch (error) {
        await this.auditService.record({
          type: 'HCM_CANCEL_TIME_OFF',
          employeeId: request.employeeId,
          locationId: request.locationId,
          status: 'FAILED',
          message: error.message
        });
        throw this.toHttpException(error);
      }
    }

    const response = await this.dataSource.transaction(async (manager) => {
      const requestRepository = manager.getRepository('TimeOffRequest');
      const freshRequest = await this.loadRequestForUpdate(id, requestRepository);

      if (freshRequest.status === RequestStatus.PENDING) {
        await this.balancesService.adjustPending(freshRequest.employeeId, freshRequest.locationId, -freshRequest.requestedHundredths, manager);
      }

      if (freshRequest.status === RequestStatus.APPROVED && hcmAfter) {
        await this.balancesService.replaceFromHcmAfterApproval(freshRequest.employeeId, freshRequest.locationId, hcmAfter, manager);
      }

      freshRequest.status = RequestStatus.CANCELLED;
      freshRequest.managerId = body.actorId;
      freshRequest.decisionReason = body.reason || null;
      freshRequest.decidedAt = new Date();
      return this.toRequestDto(await requestRepository.save(freshRequest));
    });

    await this.auditService.record({
      type: hcmCancellation ? 'HCM_CANCEL_TIME_OFF' : 'TIME_OFF_CANCELLED',
      employeeId: response.employeeId,
      locationId: response.locationId,
      status: 'SUCCESS',
      payload: response
    });

    return response;
  }

  assertHcmAppliedDebit(request, before, after) {
    const balanceDropped = after.availableHundredths <= before.availableHundredths - request.requestedHundredths;
    const versionAdvanced = after.sourceVersion > before.sourceVersion;

    if (!balanceDropped && !versionAdvanced) {
      throw new BadGatewayException('HCM accepted the filing but did not expose evidence that the debit was applied.');
    }
  }

  async assertNoOverlap(repository, employeeId, startDate, endDate) {
    const overlap = await repository
      .createQueryBuilder('request')
      .where('request.employeeId = :employeeId', { employeeId })
      .andWhere('request.status IN (:...statuses)', { statuses: ACTIVE_REQUEST_STATUSES })
      .andWhere('request.startDate <= :endDate AND request.endDate >= :startDate', { startDate, endDate })
      .getOne();

    if (overlap) {
      throw new ConflictException('Employee already has an active time-off request overlapping this date range.');
    }
  }

  async loadPendingRequest(id) {
    const request = await this.loadRequest(id);

    if (request.status !== RequestStatus.PENDING) {
      throw new ConflictException('Only pending requests can be approved.');
    }

    return request;
  }

  async loadRequest(id) {
    const request = await this.requestRepository().findOne({ where: { id } });

    if (!request) {
      throw new NotFoundException('Time-off request was not found.');
    }

    return request;
  }

  async loadRequestForUpdate(id, repository) {
    const request = await repository.findOne({ where: { id } });

    if (!request) {
      throw new NotFoundException('Time-off request was not found.');
    }

    return request;
  }

  toHttpException(error) {
    if (error instanceof HcmError && error.code === 'INVALID_DIMENSIONS') {
      return new BadRequestException(error.message);
    }

    if (error instanceof HcmError && error.code === 'INSUFFICIENT_BALANCE') {
      return new ConflictException(error.message);
    }

    if (error instanceof HcmError) {
      return new BadGatewayException(error.message);
    }

    return error;
  }

  toRequestDto(request) {
    return {
      id: request.id,
      employeeId: request.employeeId,
      locationId: request.locationId,
      startDate: request.startDate,
      endDate: request.endDate,
      requestedDays: hundredthsToDays(request.requestedHundredths),
      status: request.status,
      reason: request.reason,
      managerId: request.managerId,
      decisionReason: request.decisionReason,
      hcmTransactionId: request.hcmTransactionId,
      decidedAt: request.decidedAt,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt
    };
  }

  requestRepository() {
    return this.dataSource.getRepository('TimeOffRequest');
  }
}

Inject(DataSource)(TimeOffService, undefined, 0);
Inject(BalancesService)(TimeOffService, undefined, 1);
Inject(HCM_CLIENT)(TimeOffService, undefined, 2);
Inject(AuditService)(TimeOffService, undefined, 3);
Inject(IdempotencyService)(TimeOffService, undefined, 4);
Injectable()(TimeOffService);

module.exports = {
  TimeOffService
};
