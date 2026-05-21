const { BadRequestException } = require('@nestjs/common');
const Joi = require('joi');

const id = Joi.string().trim().min(1).max(80).pattern(/^[A-Za-z0-9._:-]+$/);
const isoDate = Joi.string().trim().pattern(/^\d{4}-\d{2}-\d{2}$/).message('{{#label}} must be in YYYY-MM-DD format');
const positiveDays = Joi.number().positive().precision(2).max(365);

function validate(schema, payload, label = 'request') {
  const { error, value } = schema.validate(payload, {
    abortEarly: false,
    allowUnknown: false,
    convert: true,
    stripUnknown: false
  });

  if (error) {
    throw new BadRequestException({
      message: `${label} validation failed`,
      details: error.details.map((detail) => detail.message)
    });
  }

  return value;
}

const createTimeOffRequestSchema = Joi.object({
  employeeId: id.required(),
  locationId: id.required(),
  startDate: isoDate.required(),
  endDate: isoDate.required(),
  requestedDays: positiveDays.required(),
  reason: Joi.string().trim().max(500).allow('', null)
});

const decisionSchema = Joi.object({
  managerId: id.required(),
  reason: Joi.string().trim().max(500).allow('', null)
});

const cancellationSchema = Joi.object({
  actorId: id.required(),
  reason: Joi.string().trim().max(500).allow('', null)
});

const batchBalanceSchema = Joi.object({
  balances: Joi.array()
    .items(
      Joi.object({
        employeeId: id.required(),
        locationId: id.required(),
        availableDays: Joi.number().min(0).precision(2).max(1000).required(),
        sourceVersion: Joi.number().integer().min(1)
      })
    )
    .min(1)
    .max(10000)
    .required()
});

const mockBalanceSchema = Joi.object({
  availableDays: Joi.number().min(0).precision(2).max(1000).required(),
  isValid: Joi.boolean().default(true),
  sourceVersion: Joi.number().integer().min(1)
});

const mockAdjustmentSchema = Joi.object({
  deltaDays: Joi.number().precision(2).min(-1000).max(1000).invalid(0).required(),
  reason: Joi.string().trim().max(500).allow('', null)
});

const hcmFailureModeSchema = Joi.object({
  mode: Joi.string().valid('normal', 'unavailable', 'silent_mismatch').required()
});

function validateDateRange(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new BadRequestException('startDate and endDate must be valid ISO dates.');
  }

  if (end < start) {
    throw new BadRequestException('endDate must be on or after startDate.');
  }
}

module.exports = {
  validate,
  createTimeOffRequestSchema,
  decisionSchema,
  cancellationSchema,
  batchBalanceSchema,
  mockBalanceSchema,
  mockAdjustmentSchema,
  hcmFailureModeSchema,
  validateDateRange
};
