import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import User from './users.entity.js';
import UsersMapper from './dto/users-mapper.js';
import UsersRepository from './users.repository.js';
import UsersService from './users.service.js';
import UsersController from './users.controller.js';
import RoomsModule from '../rooms/rooms.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([User]), RoomsModule],
  controllers: [UsersController],
  providers: [UsersMapper, UsersRepository, UsersService],
  exports: [UsersService],
})
class UsersModule {}

export default UsersModule;
