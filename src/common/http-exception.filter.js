const { Catch, HttpException, HttpStatus } = require('@nestjs/common');
const { HcmError } = require('../hcm/hcm.errors');

class HttpExceptionFilter {
  catch(exception, host) {
    const context = host.switchToHttp();
    const response = context.getResponse();
    const request = context.getRequest();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : exception instanceof HcmError
          ? exception.statusCode
          : HttpStatus.INTERNAL_SERVER_ERROR;
    const rawResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : exception instanceof HcmError
          ? exception.message
          : 'Internal server error';
    const message = typeof rawResponse === 'string' ? rawResponse : rawResponse.message;
    const details = typeof rawResponse === 'object' ? rawResponse.details : undefined;

    response.status(status).json({
      statusCode: status,
      error: HttpStatus[status] || 'Error',
      message,
      details,
      path: request.url,
      timestamp: new Date().toISOString()
    });
  }
}

Catch()(HttpExceptionFilter);

module.exports = {
  HttpExceptionFilter
};
