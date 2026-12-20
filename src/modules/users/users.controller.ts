import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import UsersService from './users.service.js';
import { CreateUserDto, UpdateUsersDto, UserResponseDto } from './dto/index.js';
import { UserRole } from './enum/user-role.enum.js';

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
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return await this.service.getUserById(id);
  }

  @Put('update/:idForUpdate')
  async updateUserRequest(
    @Param('idForUpdate') updateId: number,
    @Body() userCreateDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    return await this.service.updateUser(updateId, userCreateDto);
  }

  @Delete(':id')
  async deleteUserRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteUserById(id);
  }

  @Put('restore/:restoreId')
  async restoreUserRequest(
    @Param('restoreId', ParseIntPipe) restoreId: number,
  ): Promise<UserResponseDto> {
    return await this.service.restoreUserById(restoreId);
  }

  @Put(':userId/set-role/:role')
  async setUserRoleRequest(
    @Param('userId', ParseIntPipe) id: number,
    @Param('role', new ParseEnumPipe(UserRole)) role: UserRole,
  ): Promise<void> {
    await this.service.setUserRole(id, role);
  }

  @Put(':userId/:roomId')
  async bookRoomRequest(
    @Param('userId', ParseIntPipe) userId: number,
    @Param('roomId', ParseIntPipe) roomId: number,
  ): Promise<UserResponseDto> {
    return await this.service.bookRoom(userId, roomId);
  }

  @Put('cancel/:userId')
  async cancelRoomRequest(
    @Param('userId', ParseIntPipe) userId: number,
  ): Promise<UserResponseDto> {
    return this.service.cancelBooking(userId);
  }
}

export default UsersController;
