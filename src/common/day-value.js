const { BadRequestException } = require('@nestjs/common');

function daysToHundredths(value, fieldName = 'days') {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BadRequestException(`${fieldName} must be a finite number.`);
  }

  const hundredths = Math.round(value * 100);
  if (hundredths <= 0) {
    throw new BadRequestException(`${fieldName} must be greater than zero.`);
  }

  if (Math.abs(value * 100 - hundredths) > 0.000001) {
    throw new BadRequestException(`${fieldName} supports at most two decimal places.`);
  }

  return hundredths;
}

function optionalDaysToHundredths(value, fieldName = 'days') {
  if (value === undefined || value === null) {
    return undefined;
  }

  return daysToHundredths(value, fieldName);
}

function hundredthsToDays(value) {
  return Number((value / 100).toFixed(2));
}

function assertNonNegativeHundredths(value, fieldName) {
  if (!Number.isInteger(value) || value < 0) {
    throw new BadRequestException(`${fieldName} cannot be negative.`);
  }
}

module.exports = {
  daysToHundredths,
  optionalDaysToHundredths,
  hundredthsToDays,
  assertNonNegativeHundredths
};
