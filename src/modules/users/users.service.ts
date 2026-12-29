import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';

import UsersRepository from './users.repository.js';
import User from './users.entity.js';
import RoomsService from '../rooms/rooms.service.js';
import Room from '../rooms/rooms.entity.js';
import { UserRole } from './enum/user-role.enum.js';
import {
  CreateUserDto,
  UpdateUsersDto,
  UserResponseDto,
  UsersMapper,
} from './dto/index.js';
import {
  BookingConflictException,
  EntityCreateException,
  EntityNotFoundException,
  EntityUpdateException,
} from '../../exceptions/index.js';

@Injectable()
class UsersService {
  constructor(
    private readonly repository: UsersRepository,
    private readonly mapper: UsersMapper,
    private readonly roomsService: RoomsService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async createUser(usersCreateDto: CreateUserDto): Promise<UserResponseDto> {
    const existing: User | null = await this.repository.findUserByEmail(
      usersCreateDto.email,
    );

    if (existing) {
      throw new EntityCreateException('User', 'email');
    }

    const passwordHash: string = await this.passwordHasher.hash(
      usersCreateDto.password,
    );

    const entitity: User = this.mapper.mapUserCreateDtoToEntity(
      usersCreateDto,
      passwordHash,
    );
    await this.repository.createUser(entitity);

    return this.mapper.mapEntityToUsersResponseDto(entitity);
  }

  async getAllActiveUsers(): Promise<UserResponseDto[]> {
    const users: User[] = await this.repository.findAllActiveUsers();

    return this.mapper.mapEntityListToUsersResponseDtoList(users);
  }

  async findActiveUserById(id: number): Promise<User | null> {
    const user: User | null = await this.repository.findUserById(id);

    return user?.active ? user : null;
  }

  async findActiveUserByEmail(email: string): Promise<User | null> {
    const user: User | null = await this.repository.findUserByEmail(email);

    return user?.active ? user : null;
  }

  async getActiveEntityById(id: number): Promise<User> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user || !user.active) {
      throw new EntityNotFoundException('User', id);
    }

    return user;
  }

  async getUserById(id: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(id);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async updateUser(
    id: number,
    updateDto: UpdateUsersDto,
  ): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(id);

    if (updateDto.newName) {
      user.name = updateDto.newName;
    }

    if (updateDto.newPhone) {
      user.phone = updateDto.newPhone;
    }

    await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async deleteUserById(id: number): Promise<void> {
    const user: User = await this.getActiveEntityById(id);
    const room: Room | null = user.room;

    user.active = false;
    user.room = null;
    await this.repository.createUser(user);

    // The room becomes free when its user is deleted
    if (room) {
      await this.roomsService.releaseRoom(room.id);
    }
  }

  async restoreUserById(id: number): Promise<UserResponseDto> {
    const user: User | null = await this.repository.findUserById(id);

    if (!user) {
      throw new EntityNotFoundException('User', id);
    }

    if (user.active) {
      throw new EntityUpdateException(`User with id ${id} is already active`);
    }

    user.active = true;
    await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async setUserRole(id: number, type: UserRole): Promise<void> {
    const user: User = await this.getActiveEntityById(id);

    if (user) {
      user.userType = type;
      await this.repository.createUser(user);
    }
  }

  async bookRoom(userId: number, roomId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);

    // One user can book only one room
    if (user.room) {
      throw new BookingConflictException(`user ${userId} already has a room`);
    }

    // One room can be booked by only one user
    user.room = await this.roomsService.bookRoom(roomId);
    await this.repository.createUser(user);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }

  async cancelBooking(userId: number): Promise<UserResponseDto> {
    const user: User = await this.getActiveEntityById(userId);
    const room: Room | null = user.room;

    if (!room) {
      throw new BookingConflictException(`user ${userId} nas no booked room`);
    }

    user.room = null;
    await this.repository.createUser(user);
    await this.roomsService.releaseRoom(room.id);

    return this.mapper.mapEntityToUsersResponseDto(user);
  }
}

export default UsersService;
