const { Module } = require('@nestjs/common');
const { ConfigModule, ConfigService } = require('@nestjs/config');
const { TypeOrmModule } = require('@nestjs/typeorm');
const Joi = require('joi');
const { entities } = require('./database/entities');
const { AuditService } = require('./common/audit.service');
const { IdempotencyService } = require('./common/idempotency.service');
const { ApiKeyGuard } = require('./common/api-key.guard');
const { MockHcmEnabledGuard } = require('./common/mock-hcm-enabled.guard');
const { BalancesController } = require('./balances/balances.controller');
const { BalancesService } = require('./balances/balances.service');
const { TimeOffController } = require('./time-off/time-off.controller');
const { TimeOffService } = require('./time-off/time-off.service');
const { HcmSyncController } = require('./hcm/hcm-sync.controller');
const { MockHcmController } = require('./hcm/mock-hcm.controller');
const { MockHcmClient } = require('./hcm/mock-hcm.client');
const { HCM_CLIENT } = require('./hcm/hcm.tokens');
const { HealthController } = require('./health.controller');

const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  API_KEY: Joi.string().min(12).default('dev-api-key-change-me'),
  DB_DATABASE: Joi.string().default('./data/time-off.sqlite'),
  DB_SYNCHRONIZE: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.boolean().truthy('true').falsy('false').default(false),
    otherwise: Joi.boolean().truthy('true').falsy('false').default(true)
  }),
  CORS_ORIGIN: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.string().invalid('*').required().messages({
      'any.invalid': 'CORS_ORIGIN must not be "*" in production.'
    }),
    otherwise: Joi.string().default('*')
  }),
  ENABLE_MOCK_HCM_ENDPOINTS: Joi.when('NODE_ENV', {
    is: 'production',
    then: Joi.boolean().truthy('true').falsy('false').default(false),
    otherwise: Joi.boolean().truthy('true').falsy('false').default(true)
  })
});

class AppModule {}

Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService) => ({
        type: 'sqlite',
        database: configService.get('DB_DATABASE'),
        entities,
        synchronize: configService.get('DB_SYNCHRONIZE'),
        logging: configService.get('NODE_ENV') === 'development' ? ['error', 'warn'] : ['error']
      })
    })
  ],
  controllers: [
    HealthController,
    BalancesController,
    TimeOffController,
    HcmSyncController,
    MockHcmController
  ],
  providers: [
    ApiKeyGuard,
    MockHcmEnabledGuard,
    AuditService,
    IdempotencyService,
    BalancesService,
    TimeOffService,
    MockHcmClient,
    {
      provide: HCM_CLIENT,
      useExisting: MockHcmClient
    }
  ]
})(AppModule);

module.exports = {
  AppModule
};
