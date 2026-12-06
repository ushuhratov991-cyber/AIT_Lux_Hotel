import { TypeOrmModule } from '@nestjs/typeorm';
import { Module } from '@nestjs/common';
import Room from './rooms.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Room])],
})
class RoomsModule {}

export default RoomsModule;
