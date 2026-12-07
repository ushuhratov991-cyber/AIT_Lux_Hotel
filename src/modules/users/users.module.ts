import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import User from './users.entitity.js';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
})
class UsersModule {}

export default UsersModule;
