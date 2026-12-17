import { TypeOrmModule } from '@nestjs/typeorm';
import { Module } from '@nestjs/common';
import Room from './rooms.entity.js';
import RoomsRepository from './rooms.repository.js';
import RoomsMapper from './dto/rooms-mapper.js';
import RoomsService from './rooms.service.js';
import RoomsController from './rooms.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([Room])],
  controllers: [RoomsController],
  providers: [RoomsMapper, RoomsRepository, RoomsService],
  exports: [RoomsService, RoomsMapper],
})
class RoomsModule {}

export default RoomsModule;
