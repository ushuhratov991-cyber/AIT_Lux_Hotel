import 'dotenv/config';
import { TypeOrmModule } from '@nestjs/typeorm';

export const DBModule = TypeOrmModule.forRoot({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DATABASE ?? 'ait_lux_hotel',
  autoLoadEntities: true,
  synchronize: true,
});
