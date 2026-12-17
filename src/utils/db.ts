import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
export const DBModule = TypeOrmModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    type: 'postgres',
    host: config.getOrThrow<string>('localhost'),
    port: Number(config.getOrThrow<string>('5432')),
    username: config.getOrThrow<string>('postgres'),
    password: config.getOrThrow<string>('qwerty007'),
    database: config.getOrThrow<string>('ait_lux_hotel'),
    autoLoadEntities: true,
    // Development only: never set DB_SYNCHRONIZE=true in production.
    synchronize: config.get<string>('DB_SYNCHRONIZE') === 'true',
  }),
});
