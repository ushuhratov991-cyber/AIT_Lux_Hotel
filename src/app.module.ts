import { Module } from '@nestjs/common';
import { DBModule } from './utils/db.js';
import RoomsModule from './modules/rooms/rooms.modules.js';

@Module({
  imports: [DBModule, RoomsModule],
  
})
export class AppModule {}
