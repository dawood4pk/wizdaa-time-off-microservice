const { Injectable, UnauthorizedException } = require('@nestjs/common');

class ApiKeyGuard {
  canActivate(context) {
    const request = context.switchToHttp().getRequest();
    const configuredKey = process.env.API_KEY || 'dev-api-key-change-me';
    const providedKey = request.headers['x-api-key'];

    if (!providedKey || providedKey !== configuredKey) {
      throw new UnauthorizedException('A valid x-api-key header is required.');
    }

    return true;
  }
}

Injectable()(ApiKeyGuard);

module.exports = {
  ApiKeyGuard
};
