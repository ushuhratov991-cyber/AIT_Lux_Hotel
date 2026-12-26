
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

import { setupSwaggerModule } from './utils/swagger.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  setupSwaggerModule(app);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
