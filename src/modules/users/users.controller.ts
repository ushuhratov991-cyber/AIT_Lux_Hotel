import {
  Post,
  Put,
  Param,
  Get,
  HttpCode,
  HttpStatus,
  Delete,
  Body,
  Controller,
  ParseIntPipe,
  ParseEnumPipe,
  UseGuards,
} from '@nestjs/common';

import UsersService from './users.service.js';

import { UpdateUsersDto, UserResponseDto } from './dto/index.js';
import { UserRole } from './enum/user-role.enum.js';

import AdminGuard from '../auth/guards/admin.guard.js';
import SelfOrAdminGuard from '../auth/guards/self-or-admin.guard.js';

@Controller('users')
class UsersController {
  constructor(private readonly service: UsersService) {}

  @UseGuards(AdminGuard)
  @Get()
  async getAllActiveUsersRequest(): Promise<UserResponseDto[]> {
    return await this.service.getAllActiveUsers();
  }

  @UseGuards(SelfOrAdminGuard)
  @Get(':id')
  async getUserByIdRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto | null> {
    return await this.service.getUserById(id);
  }

  @UseGuards(SelfOrAdminGuard)
  @Put(':id')
  async updateUserRequest(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    return await this.service.updateUser(id, updateUserDto);
  }

  @Delete(':id')
  async deleteUserRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteUserById(id);
  }

  @UseGuards(AdminGuard)
  @Put(':id/restore')
  async restoreUserRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return await this.service.restoreUserById(id);
  }

  @UseGuards(AdminGuard)
  @Put(':userId/set-role/:role')
  async setUserRoleRequest(
    @Param('userId', ParseIntPipe) id: number,
    @Param('role', new ParseEnumPipe(UserRole)) role: UserRole,
  ): Promise<void> {
    await this.service.setUserRole(id, role);
  }

  @UseGuards(SelfOrAdminGuard)
  @Put('cancel/:userId')
  async cancelRoomRequest(
    @Param('userId', ParseIntPipe) userId: number,
  ): Promise<UserResponseDto> {
    return await this.service.cancelBooking(userId);
  }

  @UseGuards(SelfOrAdminGuard)
  @Put(':userId/:roomId')
  async bookRoomRequest(
    @Param('userId', ParseIntPipe) userId: number,
    @Param('roomId', ParseIntPipe) roomId: number,
  ): Promise<UserResponseDto> {
    return await this.service.bookRoom(userId, roomId);
  }
}

export default UsersController;
