import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';

import User from '../users/users.entity.js';
import UsersService from '../users/users.service.js';

@Injectable()
class JwtAuthProvider extends JwtBearerProvider<User> {
  constructor(
    private readonly usersService: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims): Promise<User | null> {
    return await this.usersService.findActiveUserById(Number(sub));
  }
}

export default JwtAuthProvider;
