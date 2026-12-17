import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
const swaggerConfig = new DocumentBuilder()
  .setTitle('Booking API')
  .setDescription('Backend API for Booking Rooms')
  .setVersion('1.0')
  .build();
export const setupSwaggerModule = (app: INestApplication) => {
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('swagger', app, swaggerDocument);
};
