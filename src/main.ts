import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setUpSwaggerModule } from './utils/swagger.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ transform: true }));

  setUpSwaggerModule(app);

  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
