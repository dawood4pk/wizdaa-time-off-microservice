const { Controller, Get } = require('@nestjs/common');
const { ApiOperation, ApiResponse, ApiTags } = require('@nestjs/swagger');
const { decorateMethod } = require('./common/decorate');

class HealthController {
  getHealth() {
    return {
      status: 'ok',
      service: 'examplehr-time-off-service',
      timestamp: new Date().toISOString()
    };
  }
}

Controller('health')(HealthController);
ApiTags('health')(HealthController);

decorateMethod(HealthController.prototype, 'getHealth', [
  Get(),
  ApiOperation({ summary: 'Liveness check.' }),
  ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        service: { type: 'string', example: 'examplehr-time-off-service' },
        timestamp: { type: 'string', format: 'date-time' }
      }
    }
  })
]);

module.exports = {
  HealthController
};
