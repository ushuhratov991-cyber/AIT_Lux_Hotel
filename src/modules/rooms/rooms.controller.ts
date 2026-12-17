import {
  Controller,
  Post,
  Delete,
  Param,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  Body,
  Get,
  ParseEnumPipe,
  Put,
} from '@nestjs/common';

import RoomsService from './rooms.service.js';

import { CreateRoomDto, RoomResponseDto } from './dto/index.js';
import { RoomsType } from './enum/room.enum.js';

@Controller('rooms')
class RoomsController {
  constructor(private readonly service: RoomsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async registerRoomRequest(
    @Body() creteRoomDto: CreateRoomDto,
  ): Promise<RoomResponseDto> {
    return await this.service.createRoom(creteRoomDto);
  }

  @Get()
  async getAllRoomsRequest(): Promise<RoomResponseDto[]> {
    return await this.service.getAllRooms();
  }

  @Get(':id')
  async getRoomByIdRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RoomResponseDto | null> {
    return await this.service.getRoomById(id);
  }

  @Put(':id/type/:roomType')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setRoomTypeRequest(
    @Param('id', ParseIntPipe) id: number,
    @Param('roomType', new ParseEnumPipe(RoomsType)) roomType: RoomsType,
  ): Promise<void> {
    await this.service.setRoomType(id, roomType);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteRoomRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteRoom(id);
  }
}

export default RoomsController;
