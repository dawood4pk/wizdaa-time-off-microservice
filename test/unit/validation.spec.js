const { BadRequestException } = require('@nestjs/common');
const {
  createTimeOffRequestSchema,
  decisionSchema,
  validate,
  validateDateRange
} = require('../../src/common/validation');

describe('validation helpers', () => {
  test('accepts a valid time-off payload', () => {
    const payload = validate(createTimeOffRequestSchema, {
      employeeId: 'emp-1',
      locationId: 'loc-1',
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      requestedDays: 2,
      reason: 'Family'
    });

    expect(payload.employeeId).toBe('emp-1');
  });

  test('rejects unknown fields defensively', () => {
    expect(() =>
      validate(decisionSchema, {
        managerId: 'mgr-1',
        unexpected: true
      })
    ).toThrow(BadRequestException);
  });

  test('rejects inverted date ranges', () => {
    expect(() => validateDateRange('2026-06-10', '2026-06-09')).toThrow(BadRequestException);
  });
});
