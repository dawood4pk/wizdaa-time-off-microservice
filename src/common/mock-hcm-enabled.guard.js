const { Injectable, NotFoundException } = require('@nestjs/common');

class MockHcmEnabledGuard {
  canActivate() {
    if (process.env.ENABLE_MOCK_HCM_ENDPOINTS === 'false') {
      throw new NotFoundException('Mock HCM endpoints are disabled.');
    }

    return true;
  }
}

Injectable()(MockHcmEnabledGuard);

module.exports = {
  MockHcmEnabledGuard
};
