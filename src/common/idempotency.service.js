const { ConflictException, Injectable, Inject } = require('@nestjs/common');
const { DataSource } = require('typeorm');
const { createHash, randomUUID } = require('crypto');
const { stableJson } = require('./stable-json');

class IdempotencyService {
  constructor(dataSource) {
    this.dataSource = dataSource;
  }

  hash(payload) {
    return createHash('sha256').update(stableJson(payload)).digest('hex');
  }

  async findReplay(key, scope, requestHash, manager) {
    if (!key) {
      return null;
    }

    const repository = this.repository(manager);
    const existing = await repository.findOne({ where: { key, scope } });

    if (!existing) {
      return null;
    }

    if (existing.requestHash !== requestHash) {
      throw new ConflictException('Idempotency-Key was already used with a different request payload.');
    }

    return JSON.parse(existing.responseBodyJson);
  }

  async store(key, scope, requestHash, resourceType, resourceId, responseBody, manager) {
    if (!key) {
      return;
    }

    const repository = this.repository(manager);
    await repository.save({
      id: randomUUID(),
      key,
      scope,
      requestHash,
      resourceType,
      resourceId,
      responseBodyJson: JSON.stringify(responseBody)
    });
  }

  repository(manager) {
    return (manager || this.dataSource.manager).getRepository('IdempotencyRecord');
  }
}

Inject(DataSource)(IdempotencyService, undefined, 0);
Injectable()(IdempotencyService);

module.exports = {
  IdempotencyService
};
