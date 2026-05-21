const { BadRequestException } = require('@nestjs/common');
const {
  assertNonNegativeHundredths,
  daysToHundredths,
  hundredthsToDays,
  optionalDaysToHundredths
} = require('../../src/common/day-value');

describe('day value helpers', () => {
  test('converts decimal days to integer hundredths', () => {
    expect(daysToHundredths(2.5)).toBe(250);
    expect(hundredthsToDays(125)).toBe(1.25);
  });

  test('rejects non-positive values', () => {
    expect(() => daysToHundredths(0)).toThrow(BadRequestException);
    expect(() => daysToHundredths(-1)).toThrow(BadRequestException);
  });

  test('rejects more than two decimal places', () => {
    expect(() => daysToHundredths(1.234)).toThrow(BadRequestException);
  });

  test('rejects non-numeric values', () => {
    expect(() => daysToHundredths('1')).toThrow(BadRequestException);
  });

  test('supports optional values', () => {
    expect(optionalDaysToHundredths(undefined)).toBeUndefined();
    expect(optionalDaysToHundredths(null)).toBeUndefined();
    expect(optionalDaysToHundredths(0.5)).toBe(50);
  });

  test('asserts non-negative integer hundredths', () => {
    expect(() => assertNonNegativeHundredths(0, 'pending')).not.toThrow();
    expect(() => assertNonNegativeHundredths(-1, 'pending')).toThrow(BadRequestException);
    expect(() => assertNonNegativeHundredths(1.5, 'pending')).toThrow(BadRequestException);
  });
});
