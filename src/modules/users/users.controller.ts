import {
  Post,
  Put,
  Param,
  Get,
  ParseArrayPipe,
  HttpCode,
  HttpStatus,
  Delete,
  Body,
  Controller,
  ParseBoolPipe,
  ParseIntPipe,
} from '@nestjs/common';

import UsersService from './users.service.js';

import { CreateUserDto, UpdateUsersDto, UserResponseDto } from './dto/index.js';

@Controller('users')
class UsersController {
  constructor(private readonly service: UsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createUserRequest(
    @Body() userCreate: CreateUserDto,
  ): Promise<UserResponseDto> {
    return await this.service.createUser(userCreate);
  }

  @Get()
  async getAllActiveUsersRequest(): Promise<UserResponseDto[]> {
    return await this.service.getAllActiveUsers();
  }

  @Get(':id')
  async getUserByIdRequest(
    @Param('id', ParseArrayPipe) id: number,
  ): Promise<UserResponseDto | null> {
    return await this.service.getUserById(id);
  }

  @Put(':updateId')
  async updateUserRequest(
    @Param('updateId', ParseBoolPipe) updateId: number,
    @Body() updateUserDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    return await this.service.updateUser(updateId, updateUserDto);
  }

  @Delete(':id')
  async deleteUserRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteUserById(id);
  }

  @Put(':resontoreId')
  async restoreUserRequest(
    @Param('restoreId', ParseIntPipe) restoreId: number,
  ): Promise<UserResponseDto> {
    return await this.service.restoreUserById(restoreId);
  }

  @Put(':userId/:roomId')
  async bookRoomRequest(
    @Param('userId', ParseIntPipe) userId: number,
    @Param('roomId', ParseIntPipe) roomId: number,
  ): Promise<UserResponseDto> {
    return await this.service.bookRoom(userId, roomId);
  }

  @Put(':userId')
  async cansaleBookingRequest(@Param('userId', ParseIntPipe) userId: number): Promise<UserResponseDto> {
    return await this.service.cancelBooking(userId); 
  }
}

export default UsersController;
