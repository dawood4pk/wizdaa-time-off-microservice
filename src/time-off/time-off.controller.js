const { Controller, Get, HttpCode, Inject, Post, Req, UseGuards } = require('@nestjs/common');
const {
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiSecurity,
  ApiTags
} = require('@nestjs/swagger');
const { TimeOffService } = require('./time-off.service');
const { ApiKeyGuard } = require('../common/api-key.guard');
const { decorateMethod } = require('../common/decorate');
const {
  cancellationBodySchema,
  createTimeOffRequestBodySchema,
  decisionBodySchema,
  errorResponseSchema,
  timeOffRequestSchema
} = require('../swagger-schemas');

class TimeOffController {
  constructor(timeOffService) {
    this.timeOffService = timeOffService;
  }

  async create(request) {
    return this.timeOffService.create(request.body, request.headers['idempotency-key']);
  }

  async list(request) {
    return this.timeOffService.list(request.query);
  }

  async getById(request) {
    return this.timeOffService.getById(request.params.id);
  }

  async approve(request) {
    return this.timeOffService.approve(request.params.id, request.body, request.headers['idempotency-key']);
  }

  async reject(request) {
    return this.timeOffService.reject(request.params.id, request.body);
  }

  async cancel(request) {
    return this.timeOffService.cancel(request.params.id, request.body);
  }
}

Inject(TimeOffService)(TimeOffController, undefined, 0);
Controller('time-off-requests')(TimeOffController);
UseGuards(ApiKeyGuard)(TimeOffController);
ApiTags('time-off requests')(TimeOffController);
ApiSecurity('api-key')(TimeOffController);

Req()(TimeOffController.prototype, 'create', 0);
decorateMethod(TimeOffController.prototype, 'create', [
  Post(),
  ApiOperation({ summary: 'Create a pending time-off request after defensive HCM balance validation.' }),
  ApiHeader({ name: 'Idempotency-Key', required: false, description: 'Prevents duplicate request creation.' }),
  ApiBody({ schema: createTimeOffRequestBodySchema }),
  ApiResponse({ status: 201, description: 'Created request.', schema: timeOffRequestSchema }),
  ApiResponse({ status: 400, description: 'Invalid request.', schema: errorResponseSchema }),
  ApiResponse({ status: 409, description: 'Insufficient balance, overlap, or idempotency conflict.', schema: errorResponseSchema })
]);

Req()(TimeOffController.prototype, 'list', 0);
decorateMethod(TimeOffController.prototype, 'list', [
  Get(),
  ApiOperation({ summary: 'List time-off requests.' }),
  ApiQuery({ name: 'employeeId', required: false }),
  ApiQuery({ name: 'status', required: false, enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] }),
  ApiResponse({ status: 200, description: 'Requests.', schema: { type: 'array', items: timeOffRequestSchema } })
]);

Req()(TimeOffController.prototype, 'getById', 0);
decorateMethod(TimeOffController.prototype, 'getById', [
  Get(':id'),
  ApiOperation({ summary: 'Get one time-off request.' }),
  ApiParam({ name: 'id', format: 'uuid' }),
  ApiResponse({ status: 200, description: 'Request.', schema: timeOffRequestSchema }),
  ApiResponse({ status: 404, description: 'Request not found.', schema: errorResponseSchema })
]);

Req()(TimeOffController.prototype, 'approve', 0);
decorateMethod(TimeOffController.prototype, 'approve', [
  Post(':id/approve'),
  HttpCode(200),
  ApiOperation({ summary: 'Approve a pending request and file it against HCM.' }),
  ApiHeader({ name: 'Idempotency-Key', required: false, description: 'Prevents duplicate approval filing.' }),
  ApiParam({ name: 'id', format: 'uuid' }),
  ApiBody({ schema: decisionBodySchema }),
  ApiResponse({ status: 200, description: 'Approved request.', schema: timeOffRequestSchema }),
  ApiResponse({ status: 409, description: 'Not pending or HCM balance changed.', schema: errorResponseSchema }),
  ApiResponse({ status: 502, description: 'HCM accepted but did not prove debit, or HCM failed.', schema: errorResponseSchema })
]);

Req()(TimeOffController.prototype, 'reject', 0);
decorateMethod(TimeOffController.prototype, 'reject', [
  Post(':id/reject'),
  HttpCode(200),
  ApiOperation({ summary: 'Reject a pending request and release the pending balance.' }),
  ApiParam({ name: 'id', format: 'uuid' }),
  ApiBody({ schema: decisionBodySchema }),
  ApiResponse({ status: 200, description: 'Rejected request.', schema: timeOffRequestSchema }),
  ApiResponse({ status: 409, description: 'Only pending requests can be rejected.', schema: errorResponseSchema })
]);

Req()(TimeOffController.prototype, 'cancel', 0);
decorateMethod(TimeOffController.prototype, 'cancel', [
  Post(':id/cancel'),
  HttpCode(200),
  ApiOperation({ summary: 'Cancel a pending request or reverse an approved request through HCM.' }),
  ApiParam({ name: 'id', format: 'uuid' }),
  ApiBody({ schema: cancellationBodySchema }),
  ApiResponse({ status: 200, description: 'Cancelled request.', schema: timeOffRequestSchema }),
  ApiResponse({ status: 409, description: 'Request cannot be cancelled.', schema: errorResponseSchema })
]);

module.exports = {
  TimeOffController
};
