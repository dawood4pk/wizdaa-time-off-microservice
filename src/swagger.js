const { DocumentBuilder, SwaggerModule } = require('@nestjs/swagger');

function setupSwagger(app) {
  const config = new DocumentBuilder()
    .setTitle('ExampleHR Time-Off Microservice')
    .setDescription(
      'JavaScript NestJS service for time-off request lifecycle management, per-employee/location balances, HCM realtime checks, and batch sync.'
    )
    .setVersion('1.0.0')
    .addApiKey(
      {
        type: 'apiKey',
        name: 'x-api-key',
        in: 'header',
        description: 'API key for protected business, admin, and mock HCM routes.'
      },
      'api-key'
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerOptions: {
      persistAuthorization: true
    }
  });
}

module.exports = {
  setupSwagger
};
