const { Controller, Get, Inject, Req, UseGuards } = require('@nestjs/common');
const { ApiOperation, ApiParam, ApiResponse, ApiSecurity, ApiTags } = require('@nestjs/swagger');
const { BalancesService } = require('./balances.service');
const { ApiKeyGuard } = require('../common/api-key.guard');
const { decorateMethod } = require('../common/decorate');
const { balanceResponseSchema, errorResponseSchema } = require('../swagger-schemas');

class BalancesController {
  constructor(balancesService) {
    this.balancesService = balancesService;
  }

  async getBalance(request) {
    return this.balancesService.getBalance(request.params.employeeId, request.params.locationId);
  }
}

Inject(BalancesService)(BalancesController, undefined, 0);
Controller('balances')(BalancesController);
UseGuards(ApiKeyGuard)(BalancesController);
ApiTags('balances')(BalancesController);
ApiSecurity('api-key')(BalancesController);

Req()(BalancesController.prototype, 'getBalance', 0);
decorateMethod(BalancesController.prototype, 'getBalance', [
  Get(':employeeId/:locationId'),
  ApiOperation({ summary: 'Read the latest HCM-backed balance for an employee/location.' }),
  ApiParam({ name: 'employeeId', example: 'emp-1001' }),
  ApiParam({ name: 'locationId', example: 'nyc' }),
  ApiResponse({ status: 200, description: 'Balance snapshot.', schema: balanceResponseSchema }),
  ApiResponse({ status: 400, description: 'Invalid HCM dimensions.', schema: errorResponseSchema }),
  ApiResponse({ status: 401, description: 'Missing or invalid API key.', schema: errorResponseSchema }),
  ApiResponse({ status: 502, description: 'HCM failure.', schema: errorResponseSchema })
]);

module.exports = {
  BalancesController
};
