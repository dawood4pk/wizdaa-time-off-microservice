require('reflect-metadata');

const { Test } = require('@nestjs/testing');
const helmet = require('helmet');
const { HttpExceptionFilter } = require('../../src/common/http-exception.filter');
const { setupSwagger } = require('../../src/swagger');

async function createTestApp() {
  process.env.NODE_ENV = 'test';
  process.env.API_KEY = 'test-api-key-123';
  process.env.DB_DATABASE = ':memory:';
  process.env.DB_SYNCHRONIZE = 'true';
  process.env.CORS_ORIGIN = '*';
  process.env.ENABLE_MOCK_HCM_ENDPOINTS = 'true';

  const { AppModule } = require('../../src/app.module');
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule]
  }).compile();

  const app = moduleRef.createNestApplication();
  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  setupSwagger(app);
  await app.init();

  return app;
}

function auth(requestBuilder) {
  return requestBuilder.set('x-api-key', process.env.API_KEY);
}

module.exports = {
  createTestApp,
  auth
};
