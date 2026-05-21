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
const { HCM_CLIENT } = require('../hcm/hcm.tokens');
const { HcmError } = require('../hcm/hcm.errors');
const { daysToHundredths, hundredthsToDays } = require('../common/day-value');
const { AuditService } = require('../common/audit.service');

class BalancesService {
  constructor(dataSource, hcmClient, auditService) {
    this.dataSource = dataSource;
    this.hcmClient = hcmClient;
    this.auditService = auditService;
  }

  async getBalance(employeeId, locationId) {
    const hcmBalance = await this.safeGetHcmBalance(employeeId, locationId);
    const local = await this.upsertFromHcmBalance(hcmBalance);
    return this.toBalanceDto(local);
  }

  async syncBatch(payload) {
    const incomingKeys = new Set();
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository('Balance');

      for (const item of payload.balances) {
        const key = this.key(item.employeeId, item.locationId);
        incomingKeys.add(key);
        const existing = await repository.findOne({ where: { employeeId: item.employeeId, locationId: item.locationId } });
        await repository.save({
          id: existing ? existing.id : randomUUID(),
          employeeId: item.employeeId,
          locationId: item.locationId,
          availableHundredths: daysToHundredths(item.availableDays, 'availableDays'),
          pendingHundredths: existing ? existing.pendingHundredths : 0,
          sourceVersion: item.sourceVersion || (existing ? existing.sourceVersion + 1 : 1),
          isStale: false,
          lastSyncedAt: now
        });
      }

      const allBalances = await repository.find();
      for (const existing of allBalances) {
        if (!incomingKeys.has(this.key(existing.employeeId, existing.locationId))) {
          existing.isStale = true;
          await repository.save(existing);
        }
      }
    });

    await this.auditService.record({
      type: 'HCM_BATCH_SYNC',
      status: 'SUCCESS',
      message: `Synced ${payload.balances.length} balances from HCM batch.`,
      payload: { count: payload.balances.length }
    });

    return {
      synced: payload.balances.length,
      staleMarked: await this.balanceRepository().count({ where: { isStale: true } })
    };
  }

  async upsertFromHcmBalance(hcmBalance, manager) {
    const repository = this.balanceRepository(manager);
    const existing = await repository.findOne({
      where: {
        employeeId: hcmBalance.employeeId,
        locationId: hcmBalance.locationId
      }
    });

    return repository.save({
      id: existing ? existing.id : randomUUID(),
      employeeId: hcmBalance.employeeId,
      locationId: hcmBalance.locationId,
      availableHundredths: hcmBalance.availableHundredths,
      pendingHundredths: existing ? existing.pendingHundredths : 0,
      sourceVersion: hcmBalance.sourceVersion || (existing ? existing.sourceVersion + 1 : 1),
      isStale: false,
      lastSyncedAt: new Date()
    });
  }

  async adjustPending(employeeId, locationId, deltaHundredths, manager) {
    const repository = this.balanceRepository(manager);
    const balance = await repository.findOne({ where: { employeeId, locationId } });

    if (!balance) {
      throw new NotFoundException('Local balance snapshot was not found.');
    }

    const nextPending = balance.pendingHundredths + deltaHundredths;
    if (nextPending < 0) {
      throw new ConflictException('Pending balance cannot become negative.');
    }

    balance.pendingHundredths = nextPending;
    return repository.save(balance);
  }

  async replaceFromHcmAfterApproval(employeeId, locationId, hcmBalance, manager) {
    const repository = this.balanceRepository(manager);
    const balance = await repository.findOne({ where: { employeeId, locationId } });

    if (!balance) {
      throw new NotFoundException('Local balance snapshot was not found.');
    }

    balance.availableHundredths = hcmBalance.availableHundredths;
    balance.sourceVersion = hcmBalance.sourceVersion || balance.sourceVersion + 1;
    balance.isStale = false;
    balance.lastSyncedAt = new Date();
    return repository.save(balance);
  }

  assertCanReserve(balance, requestedHundredths) {
    const availableAfterPending = balance.availableHundredths - balance.pendingHundredths;

    if (availableAfterPending < requestedHundredths) {
      throw new ConflictException('Insufficient available balance after existing pending requests.');
    }
  }

  async safeGetHcmBalance(employeeId, locationId) {
    try {
      const result = await this.hcmClient.getBalance(employeeId, locationId);
      await this.auditService.record({
        type: 'HCM_REALTIME_BALANCE_READ',
        employeeId,
        locationId,
        status: 'SUCCESS',
        payload: result
      });
      return result;
    } catch (error) {
      await this.auditService.record({
        type: 'HCM_REALTIME_BALANCE_READ',
        employeeId,
        locationId,
        status: 'FAILED',
        message: error.message
      });
      throw this.toHttpException(error);
    }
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

  toBalanceDto(balance) {
    return {
      employeeId: balance.employeeId,
      locationId: balance.locationId,
      availableDays: hundredthsToDays(balance.availableHundredths),
      pendingDays: hundredthsToDays(balance.pendingHundredths),
      spendableDays: hundredthsToDays(balance.availableHundredths - balance.pendingHundredths),
      sourceVersion: balance.sourceVersion,
      isStale: balance.isStale,
      lastSyncedAt: balance.lastSyncedAt
    };
  }

  key(employeeId, locationId) {
    return `${employeeId}::${locationId}`;
  }

  balanceRepository(manager) {
    return (manager || this.dataSource.manager).getRepository('Balance');
  }
}

Inject(DataSource)(BalancesService, undefined, 0);
Inject(HCM_CLIENT)(BalancesService, undefined, 1);
Inject(AuditService)(BalancesService, undefined, 2);
Injectable()(BalancesService);

module.exports = {
  BalancesService
};
