import { Module } from '@nestjs/common';
import { DBModule } from './utils/db.js';

//modules
import UsersModule from './modules/users/users.module.js';
import RoomsModule from './modules/rooms/rooms.module.js';
import AiModule from './modules/ai/ai.module.js';

@Module({
  imports: [DBModule, AiModule, UsersModule, RoomsModule],
})
export class AppModule {}
