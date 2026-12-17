import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { DBModule } from './utils/db.js';

//modules
import UsersModule from './modules/users/users.module.js';
import RoomsModule from './modules/rooms/rooms.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DBModule,
    UsersModule,
    RoomsModule,
  ],
})
export class AppModule {}
