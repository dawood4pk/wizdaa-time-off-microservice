const { Controller, HttpCode, Inject, Post, Req, UseGuards } = require('@nestjs/common');
const { ApiBody, ApiOperation, ApiResponse, ApiSecurity, ApiTags } = require('@nestjs/swagger');
const { BalancesService } = require('../balances/balances.service');
const { ApiKeyGuard } = require('../common/api-key.guard');
const { decorateMethod } = require('../common/decorate');
const { batchBalanceSchema, validate } = require('../common/validation');
const { batchBodySchema, errorResponseSchema } = require('../swagger-schemas');

class HcmSyncController {
  constructor(balancesService) {
    this.balancesService = balancesService;
  }

  async syncBatch(request) {
    const payload = validate(batchBalanceSchema, request.body, 'HCM batch');
    return this.balancesService.syncBatch(payload);
  }
}

Inject(BalancesService)(HcmSyncController, undefined, 0);
Controller('hcm/balances')(HcmSyncController);
UseGuards(ApiKeyGuard)(HcmSyncController);
ApiTags('hcm sync')(HcmSyncController);
ApiSecurity('api-key')(HcmSyncController);

Req()(HcmSyncController.prototype, 'syncBatch', 0);
decorateMethod(HcmSyncController.prototype, 'syncBatch', [
  Post('batch'),
  HttpCode(200),
  ApiOperation({ summary: 'Ingest a full HCM balance corpus and mark missing balances stale.' }),
  ApiBody({ schema: batchBodySchema }),
  ApiResponse({
    status: 200,
    description: 'Batch sync result.',
    schema: {
      type: 'object',
      properties: {
        synced: { type: 'integer', example: 2 },
        staleMarked: { type: 'integer', example: 1 }
      }
    }
  }),
  ApiResponse({ status: 400, description: 'Invalid batch payload.', schema: errorResponseSchema })
]);

module.exports = {
  HcmSyncController
};
