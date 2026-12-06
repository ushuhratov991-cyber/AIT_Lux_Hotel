import { Module } from '@nestjs/common';
import { DBModule } from './utils/db.js';
import RoomModule from './modules/rooms/rooms.modules.js';

@Module({
  imports: [DBModule, RoomModule],
  
})
export class AppModule {}
