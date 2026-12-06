import { Module } from '@nestjs/common';

import { DBModule } from './utils/db.js';

//modules
import UsersModule from './modules/users/users.module.js';
import RoomsModule from './modules/rooms/rooms.modules.js';

@Module({
  imports: [DBModule, UsersModule, RoomsModule],
})
export class AppModule {}
