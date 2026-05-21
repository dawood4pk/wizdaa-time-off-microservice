require('reflect-metadata');

const fs = require('fs');
const path = require('path');
const { NestFactory } = require('@nestjs/core');
const helmet = require('helmet');
const { AppModule } = require('./app.module');
const { HttpExceptionFilter } = require('./common/http-exception.filter');
const { setupSwagger } = require('./swagger');

async function bootstrap() {
  const databasePath = process.env.DB_DATABASE || './data/time-off.sqlite';
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  }

  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN === '*' ? true : (process.env.CORS_ORIGIN || '').split(',').map((origin) => origin.trim())
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  setupSwagger(app);

  const port = Number(process.env.PORT || 3000);
  await app.listen(port);
  console.warn(`Time-Off Microservice listening on http://localhost:${port}`);
  console.warn(`Swagger docs available at http://localhost:${port}/docs`);
}

if (require.main === module) {
  bootstrap();
}

module.exports = {
  bootstrap
};
