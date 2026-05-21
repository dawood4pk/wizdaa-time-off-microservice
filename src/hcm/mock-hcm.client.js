const { Injectable, Inject } = require('@nestjs/common');
const { DataSource } = require('typeorm');
const { randomUUID } = require('crypto');
const { daysToHundredths, hundredthsToDays } = require('../common/day-value');
const { HcmError } = require('./hcm.errors');

class MockHcmClient {
  constructor(dataSource) {
    this.dataSource = dataSource;
    this.failureMode = 'normal';
  }

  async getBalance(employeeId, locationId) {
    this.throwIfUnavailable();
    const record = await this.balanceRepository().findOne({ where: { employeeId, locationId } });

    if (!record || !record.isValid) {
      throw new HcmError('INVALID_DIMENSIONS', 'HCM rejected the employee/location dimensions.', 400);
    }

    return {
      employeeId,
      locationId,
      availableHundredths: record.availableHundredths,
      availableDays: hundredthsToDays(record.availableHundredths),
      sourceVersion: record.sourceVersion
    };
  }

  async fileTimeOff(payload) {
    this.throwIfUnavailable();
    const repository = this.balanceRepository();
    const record = await repository.findOne({ where: { employeeId: payload.employeeId, locationId: payload.locationId } });

    if (!record || !record.isValid) {
      throw new HcmError('INVALID_DIMENSIONS', 'HCM rejected the employee/location dimensions.', 400);
    }

    if (record.availableHundredths < payload.requestedHundredths) {
      throw new HcmError('INSUFFICIENT_BALANCE', 'HCM rejected the request because the balance is insufficient.', 409);
    }

    const transactionId = `hcm_${randomUUID()}`;

    if (this.failureMode !== 'silent_mismatch') {
      record.availableHundredths -= payload.requestedHundredths;
      record.sourceVersion += 1;
      await repository.save(record);
    }

    return {
      transactionId,
      accepted: true
    };
  }

  async cancelTimeOff(payload) {
    this.throwIfUnavailable();
    const repository = this.balanceRepository();
    const record = await repository.findOne({ where: { employeeId: payload.employeeId, locationId: payload.locationId } });

    if (!record || !record.isValid) {
      throw new HcmError('INVALID_DIMENSIONS', 'HCM rejected the employee/location dimensions.', 400);
    }

    record.availableHundredths += payload.requestedHundredths;
    record.sourceVersion += 1;
    await repository.save(record);

    return {
      transactionId: `hcm_cancel_${randomUUID()}`,
      accepted: true
    };
  }

  async seedBalance(employeeId, locationId, payload) {
    const repository = this.balanceRepository();
    const existing = await repository.findOne({ where: { employeeId, locationId } });
    const availableHundredths = daysToHundredths(payload.availableDays, 'availableDays');
    const record = {
      id: existing ? existing.id : randomUUID(),
      employeeId,
      locationId,
      availableHundredths,
      sourceVersion: payload.sourceVersion || (existing ? existing.sourceVersion + 1 : 1),
      isValid: payload.isValid !== false
    };

    return this.toExternalBalance(await repository.save(record));
  }

  async adjustBalance(employeeId, locationId, payload) {
    const repository = this.balanceRepository();
    const existing = await repository.findOne({ where: { employeeId, locationId } });

    if (!existing) {
      throw new HcmError('INVALID_DIMENSIONS', 'Cannot adjust a missing HCM balance.', 404);
    }

    const deltaHundredths = Math.round(payload.deltaDays * 100);
    existing.availableHundredths = Math.max(0, existing.availableHundredths + deltaHundredths);
    existing.sourceVersion += 1;

    return this.toExternalBalance(await repository.save(existing));
  }

  async listBalances() {
    const records = await this.balanceRepository().find({ order: { employeeId: 'ASC', locationId: 'ASC' } });
    return records.map((record) => this.toExternalBalance(record));
  }

  setFailureMode(mode) {
    this.failureMode = mode;
    return {
      mode: this.failureMode
    };
  }

  getFailureMode() {
    return {
      mode: this.failureMode
    };
  }

  throwIfUnavailable() {
    if (this.failureMode === 'unavailable') {
      throw new HcmError('HCM_UNAVAILABLE', 'HCM is temporarily unavailable.', 503);
    }
  }

  balanceRepository() {
    return this.dataSource.getRepository('MockHcmBalance');
  }

  toExternalBalance(record) {
    return {
      employeeId: record.employeeId,
      locationId: record.locationId,
      availableDays: hundredthsToDays(record.availableHundredths),
      availableHundredths: record.availableHundredths,
      sourceVersion: record.sourceVersion,
      isValid: record.isValid
    };
  }
}

Inject(DataSource)(MockHcmClient, undefined, 0);
Injectable()(MockHcmClient);

module.exports = {
  MockHcmClient
};
