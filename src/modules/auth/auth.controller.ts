import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';

import AuthService from './auth.service.js';
import User from '../users/users.entity.js';
import UsersService from '../users/users.service.js';
import { CreateUserDto, UserResponseDto } from '../users/dto/index.js';
import { AccessTokenDto, LoginDto } from './dto/index.js';

@Controller('auth')
class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly usersService: UsersService,
  ) {}

  @Public()
  @Post('register')
  async registerRequest(
    @Body() createUserDto: CreateUserDto,
  ): Promise<AccessTokenDto> {
    return await this.service.register(createUserDto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async loginRequest(@Body() login: LoginDto): Promise<AccessTokenDto> {
    return await this.service.login(login);
  }

  @Get('me')
  async getCurrentUserRequest(
    @CurrentUser() user: User,
  ): Promise<UserResponseDto> {
    return await this.usersService.getUserById(user.id);
  }
}

export default AuthController;
