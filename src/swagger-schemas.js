const errorResponseSchema = {
  type: 'object',
  properties: {
    statusCode: { type: 'integer', example: 409 },
    error: { type: 'string', example: 'Conflict' },
    message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
    details: { type: 'array', items: { type: 'string' } },
    path: { type: 'string', example: '/api/v1/time-off-requests' },
    timestamp: { type: 'string', format: 'date-time' }
  }
};

const balanceResponseSchema = {
  type: 'object',
  properties: {
    employeeId: { type: 'string', example: 'emp-1001' },
    locationId: { type: 'string', example: 'nyc' },
    availableDays: { type: 'number', example: 10 },
    pendingDays: { type: 'number', example: 2 },
    spendableDays: { type: 'number', example: 8 },
    sourceVersion: { type: 'integer', example: 3 },
    isStale: { type: 'boolean', example: false },
    lastSyncedAt: { type: 'string', format: 'date-time' }
  }
};

const timeOffRequestSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    employeeId: { type: 'string', example: 'emp-1001' },
    locationId: { type: 'string', example: 'nyc' },
    startDate: { type: 'string', format: 'date', example: '2026-06-10' },
    endDate: { type: 'string', format: 'date', example: '2026-06-11' },
    requestedDays: { type: 'number', example: 2 },
    status: { type: 'string', enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] },
    reason: { type: 'string', nullable: true, example: 'Family event' },
    managerId: { type: 'string', nullable: true, example: 'mgr-44' },
    decisionReason: { type: 'string', nullable: true, example: 'Coverage confirmed' },
    hcmTransactionId: { type: 'string', nullable: true },
    decidedAt: { type: 'string', format: 'date-time', nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' }
  }
};

const createTimeOffRequestBodySchema = {
  type: 'object',
  required: ['employeeId', 'locationId', 'startDate', 'endDate', 'requestedDays'],
  additionalProperties: false,
  properties: {
    employeeId: { type: 'string', example: 'emp-1001' },
    locationId: { type: 'string', example: 'nyc' },
    startDate: { type: 'string', format: 'date', example: '2026-06-10' },
    endDate: { type: 'string', format: 'date', example: '2026-06-11' },
    requestedDays: { type: 'number', minimum: 0.01, maximum: 365, example: 2 },
    reason: { type: 'string', maxLength: 500, example: 'Family event' }
  }
};

const decisionBodySchema = {
  type: 'object',
  required: ['managerId'],
  additionalProperties: false,
  properties: {
    managerId: { type: 'string', example: 'mgr-44' },
    reason: { type: 'string', maxLength: 500, example: 'Coverage confirmed' }
  }
};

const cancellationBodySchema = {
  type: 'object',
  required: ['actorId'],
  additionalProperties: false,
  properties: {
    actorId: { type: 'string', example: 'emp-1001' },
    reason: { type: 'string', maxLength: 500, example: 'Plans changed' }
  }
};

const batchBodySchema = {
  type: 'object',
  required: ['balances'],
  additionalProperties: false,
  properties: {
    balances: {
      type: 'array',
      minItems: 1,
      maxItems: 10000,
      items: {
        type: 'object',
        required: ['employeeId', 'locationId', 'availableDays'],
        additionalProperties: false,
        properties: {
          employeeId: { type: 'string', example: 'emp-1001' },
          locationId: { type: 'string', example: 'nyc' },
          availableDays: { type: 'number', example: 12.5 },
          sourceVersion: { type: 'integer', example: 4 }
        }
      }
    }
  }
};

const mockBalanceBodySchema = {
  type: 'object',
  required: ['availableDays'],
  additionalProperties: false,
  properties: {
    availableDays: { type: 'number', example: 10 },
    isValid: { type: 'boolean', example: true },
    sourceVersion: { type: 'integer', example: 1 }
  }
};

const mockAdjustmentBodySchema = {
  type: 'object',
  required: ['deltaDays'],
  additionalProperties: false,
  properties: {
    deltaDays: { type: 'number', example: 1.5 },
    reason: { type: 'string', example: 'Work anniversary bonus' }
  }
};

const mockFailureModeBodySchema = {
  type: 'object',
  required: ['mode'],
  additionalProperties: false,
  properties: {
    mode: { type: 'string', enum: ['normal', 'unavailable', 'silent_mismatch'], example: 'silent_mismatch' }
  }
};

module.exports = {
  errorResponseSchema,
  balanceResponseSchema,
  timeOffRequestSchema,
  createTimeOffRequestBodySchema,
  decisionBodySchema,
  cancellationBodySchema,
  batchBodySchema,
  mockBalanceBodySchema,
  mockAdjustmentBodySchema,
  mockFailureModeBodySchema
};
