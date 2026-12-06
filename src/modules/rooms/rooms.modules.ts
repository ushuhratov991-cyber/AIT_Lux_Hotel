import { TypeOrmModule } from '@nestjs/typeorm';
import { Module } from '@nestjs/common';
import Room from './rooms.entity.js';
import RoomsRepository from './rooms.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([Room])],
  providers: [RoomsRepository],
})
class RoomsModule {}

export default RoomsModule;
