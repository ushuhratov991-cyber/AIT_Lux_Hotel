import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';

import User from '../users/users.entity.js';
import UsersService from '../users/users.service.js';
import { CreateUserDto, UserResponseDto } from '../users/dto/index.js';
import { AccessTokenDto, LoginDto } from './dto/index.js';

@Injectable()
class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
  ) {}

  private async issueToken(userId: number): Promise<AccessTokenDto> {
    return await this.tokenService.issue(String(userId));
  }

  async register(createUserDto: CreateUserDto): Promise<AccessTokenDto> {
    const user: UserResponseDto =
      await this.usersService.createUser(createUserDto);

    return await this.issueToken(user.id);
  }

  async login({ email, password }: LoginDto): Promise<AccessTokenDto> {
    const user: User | null =
      await this.usersService.findActiveUserByEmail(email);

    const isPasswordValid: boolean = await this.passwordHasher.verify(
      password,
      user?.password,
    );

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return await this.issueToken(user.id);
  }
}

export default AuthService;
