const { EntitySchema } = require('typeorm');

const BalanceEntity = new EntitySchema({
  name: 'Balance',
  tableName: 'balances',
  columns: {
    id: {
      type: 'varchar',
      primary: true
    },
    employeeId: {
      type: 'varchar',
      length: 80
    },
    locationId: {
      type: 'varchar',
      length: 80
    },
    availableHundredths: {
      type: 'integer'
    },
    pendingHundredths: {
      type: 'integer',
      default: 0
    },
    sourceVersion: {
      type: 'integer',
      default: 1
    },
    isStale: {
      type: 'boolean',
      default: false
    },
    lastSyncedAt: {
      type: 'datetime'
    },
    createdAt: {
      type: 'datetime',
      createDate: true
    },
    updatedAt: {
      type: 'datetime',
      updateDate: true
    }
  },
  uniques: [
    {
      name: 'UQ_balances_employee_location',
      columns: ['employeeId', 'locationId']
    }
  ],
  indices: [
    {
      name: 'IDX_balances_employee',
      columns: ['employeeId']
    }
  ]
});

const TimeOffRequestEntity = new EntitySchema({
  name: 'TimeOffRequest',
  tableName: 'time_off_requests',
  columns: {
    id: {
      type: 'varchar',
      primary: true
    },
    employeeId: {
      type: 'varchar',
      length: 80
    },
    locationId: {
      type: 'varchar',
      length: 80
    },
    startDate: {
      type: 'date'
    },
    endDate: {
      type: 'date'
    },
    requestedHundredths: {
      type: 'integer'
    },
    status: {
      type: 'varchar',
      length: 24
    },
    reason: {
      type: 'varchar',
      nullable: true,
      length: 500
    },
    managerId: {
      type: 'varchar',
      nullable: true,
      length: 80
    },
    decisionReason: {
      type: 'varchar',
      nullable: true,
      length: 500
    },
    hcmTransactionId: {
      type: 'varchar',
      nullable: true,
      length: 120
    },
    idempotencyKey: {
      type: 'varchar',
      nullable: true,
      length: 200
    },
    decidedAt: {
      type: 'datetime',
      nullable: true
    },
    createdAt: {
      type: 'datetime',
      createDate: true
    },
    updatedAt: {
      type: 'datetime',
      updateDate: true
    }
  },
  indices: [
    {
      name: 'IDX_time_off_employee_status',
      columns: ['employeeId', 'status']
    },
    {
      name: 'IDX_time_off_idempotency',
      columns: ['idempotencyKey']
    }
  ]
});

const HcmSyncEventEntity = new EntitySchema({
  name: 'HcmSyncEvent',
  tableName: 'hcm_sync_events',
  columns: {
    id: {
      type: 'varchar',
      primary: true
    },
    type: {
      type: 'varchar',
      length: 80
    },
    employeeId: {
      type: 'varchar',
      nullable: true,
      length: 80
    },
    locationId: {
      type: 'varchar',
      nullable: true,
      length: 80
    },
    status: {
      type: 'varchar',
      length: 24
    },
    message: {
      type: 'varchar',
      nullable: true,
      length: 500
    },
    payloadJson: {
      type: 'text',
      nullable: true
    },
    createdAt: {
      type: 'datetime',
      createDate: true
    }
  },
  indices: [
    {
      name: 'IDX_hcm_events_type_created',
      columns: ['type', 'createdAt']
    }
  ]
});

const IdempotencyRecordEntity = new EntitySchema({
  name: 'IdempotencyRecord',
  tableName: 'idempotency_records',
  columns: {
    id: {
      type: 'varchar',
      primary: true
    },
    key: {
      type: 'varchar',
      length: 200
    },
    scope: {
      type: 'varchar',
      length: 200
    },
    requestHash: {
      type: 'varchar',
      length: 64
    },
    resourceType: {
      type: 'varchar',
      length: 80
    },
    resourceId: {
      type: 'varchar',
      length: 120
    },
    responseBodyJson: {
      type: 'text'
    },
    createdAt: {
      type: 'datetime',
      createDate: true
    }
  },
  uniques: [
    {
      name: 'UQ_idempotency_key_scope',
      columns: ['key', 'scope']
    }
  ]
});

const MockHcmBalanceEntity = new EntitySchema({
  name: 'MockHcmBalance',
  tableName: 'mock_hcm_balances',
  columns: {
    id: {
      type: 'varchar',
      primary: true
    },
    employeeId: {
      type: 'varchar',
      length: 80
    },
    locationId: {
      type: 'varchar',
      length: 80
    },
    availableHundredths: {
      type: 'integer'
    },
    sourceVersion: {
      type: 'integer',
      default: 1
    },
    isValid: {
      type: 'boolean',
      default: true
    },
    updatedAt: {
      type: 'datetime',
      updateDate: true
    },
    createdAt: {
      type: 'datetime',
      createDate: true
    }
  },
  uniques: [
    {
      name: 'UQ_mock_hcm_employee_location',
      columns: ['employeeId', 'locationId']
    }
  ]
});

module.exports = {
  BalanceEntity,
  TimeOffRequestEntity,
  HcmSyncEventEntity,
  IdempotencyRecordEntity,
  MockHcmBalanceEntity,
  entities: [
    BalanceEntity,
    TimeOffRequestEntity,
    HcmSyncEventEntity,
    IdempotencyRecordEntity,
    MockHcmBalanceEntity
  ]
};
