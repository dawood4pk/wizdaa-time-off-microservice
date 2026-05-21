const { Controller, Get, HttpCode, Inject, Post, Put, Req, UseGuards } = require('@nestjs/common');
const {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags
} = require('@nestjs/swagger');
const { MockHcmClient } = require('./mock-hcm.client');
const { ApiKeyGuard } = require('../common/api-key.guard');
const { MockHcmEnabledGuard } = require('../common/mock-hcm-enabled.guard');
const { decorateMethod } = require('../common/decorate');
const {
  hcmFailureModeSchema,
  mockAdjustmentSchema,
  mockBalanceSchema,
  validate
} = require('../common/validation');
const {
  errorResponseSchema,
  mockAdjustmentBodySchema,
  mockBalanceBodySchema,
  mockFailureModeBodySchema
} = require('../swagger-schemas');

const mockBalanceResponseSchema = {
  type: 'object',
  properties: {
    employeeId: { type: 'string', example: 'emp-1001' },
    locationId: { type: 'string', example: 'nyc' },
    availableDays: { type: 'number', example: 10 },
    availableHundredths: { type: 'integer', example: 1000 },
    sourceVersion: { type: 'integer', example: 1 },
    isValid: { type: 'boolean', example: true }
  }
};

class MockHcmController {
  constructor(mockHcmClient) {
    this.mockHcmClient = mockHcmClient;
  }

  async listBalances() {
    return this.mockHcmClient.listBalances();
  }

  async seedBalance(request) {
    const payload = validate(mockBalanceSchema, request.body, 'mock HCM balance');
    return this.mockHcmClient.seedBalance(request.params.employeeId, request.params.locationId, payload);
  }

  async adjustBalance(request) {
    const payload = validate(mockAdjustmentSchema, request.body, 'mock HCM adjustment');
    return this.mockHcmClient.adjustBalance(request.params.employeeId, request.params.locationId, payload);
  }

  async setFailureMode(request) {
    const payload = validate(hcmFailureModeSchema, request.body, 'mock HCM failure mode');
    return this.mockHcmClient.setFailureMode(payload.mode);
  }

  async getFailureMode() {
    return this.mockHcmClient.getFailureMode();
  }
}

Inject(MockHcmClient)(MockHcmController, undefined, 0);
Controller('mock-hcm')(MockHcmController);
UseGuards(ApiKeyGuard, MockHcmEnabledGuard)(MockHcmController);
ApiTags('mock hcm')(MockHcmController);
ApiSecurity('api-key')(MockHcmController);

decorateMethod(MockHcmController.prototype, 'listBalances', [
  Get('balances'),
  ApiOperation({ summary: 'List mock HCM source-of-truth balances.' }),
  ApiResponse({ status: 200, schema: { type: 'array', items: mockBalanceResponseSchema } })
]);

Req()(MockHcmController.prototype, 'seedBalance', 0);
decorateMethod(MockHcmController.prototype, 'seedBalance', [
  Put('balances/:employeeId/:locationId'),
  ApiOperation({ summary: 'Create or replace a mock HCM balance.' }),
  ApiParam({ name: 'employeeId', example: 'emp-1001' }),
  ApiParam({ name: 'locationId', example: 'nyc' }),
  ApiBody({ schema: mockBalanceBodySchema }),
  ApiResponse({ status: 200, schema: mockBalanceResponseSchema }),
  ApiResponse({ status: 400, schema: errorResponseSchema })
]);

Req()(MockHcmController.prototype, 'adjustBalance', 0);
decorateMethod(MockHcmController.prototype, 'adjustBalance', [
  Post('balances/:employeeId/:locationId/adjust'),
  HttpCode(200),
  ApiOperation({ summary: 'Simulate an external HCM balance change such as an anniversary bonus.' }),
  ApiParam({ name: 'employeeId', example: 'emp-1001' }),
  ApiParam({ name: 'locationId', example: 'nyc' }),
  ApiBody({ schema: mockAdjustmentBodySchema }),
  ApiResponse({ status: 200, schema: mockBalanceResponseSchema }),
  ApiResponse({ status: 404, schema: errorResponseSchema })
]);

Req()(MockHcmController.prototype, 'setFailureMode', 0);
decorateMethod(MockHcmController.prototype, 'setFailureMode', [
  Post('failure-mode'),
  HttpCode(200),
  ApiOperation({ summary: 'Set mock HCM failure behavior for regression tests.' }),
  ApiBody({ schema: mockFailureModeBodySchema }),
  ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      properties: {
        mode: { type: 'string', example: 'silent_mismatch' }
      }
    }
  })
]);

decorateMethod(MockHcmController.prototype, 'getFailureMode', [
  Get('failure-mode'),
  ApiOperation({ summary: 'Read the current mock HCM failure mode.' }),
  ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      properties: {
        mode: { type: 'string', example: 'normal' }
      }
    }
  })
]);

module.exports = {
  MockHcmController
};
