import { Injectable } from '@nestjs/common';

import RoomsMapper from '../../rooms/dto/rooms-mapper.dto.js';
import { CreateUserDto } from './requests/create-users.dto.js';
import { UserResponseDto } from './responses/users-response.dto.js';
import User from '../users.entitity.js';

@Injectable()
class UsersMapper {
  constructor(private readonly roomsMapper: RoomsMapper) {}

  mapUserCreateDtoToEntity(userSaveDto: CreateUserDto): User {
    const entity: User = new User();

    entity.email = userSaveDto.email;
    entity.password = userSaveDto.password;
    entity.phone = userSaveDto.phone;

    return entity;
  }

  mapEntityToUsersResponseDto(entitity: User): UserResponseDto {
    const userResponseDto: UserResponseDto = new UserResponseDto();

    userResponseDto.id = entitity.id;
    userResponseDto.email = entitity.email;
    userResponseDto.phone = entitity.phone;
    userResponseDto.room = this.roomsMapper.mapRoomEntityToDto(entitity.room);

    return userResponseDto;
  }

  mapEntityListToUsersResponseDtoList(entitityList: User[]): UserResponseDto[] {
    return entitityList.map((user: User) =>
      this.mapEntityToUsersResponseDto(user),
    );
  }
}

export default UsersMapper;
