const { Injectable, Inject } = require('@nestjs/common');
const { DataSource } = require('typeorm');
const { randomUUID } = require('crypto');

class AuditService {
  constructor(dataSource) {
    this.dataSource = dataSource;
  }

  async record(event) {
    const repository = this.dataSource.getRepository('HcmSyncEvent');
    await repository.save({
      id: randomUUID(),
      type: event.type,
      employeeId: event.employeeId || null,
      locationId: event.locationId || null,
      status: event.status,
      message: event.message || null,
      payloadJson: event.payload ? JSON.stringify(event.payload) : null
    });
  }
}

Inject(DataSource)(AuditService, undefined, 0);
Injectable()(AuditService);

module.exports = {
  AuditService
};
