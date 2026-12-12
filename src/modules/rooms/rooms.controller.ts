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
    @Body() createRoomDto: CreateRoomDto,
  ): Promise<RoomResponseDto> {
    return await this.service.createRoom(createRoomDto);
  }

  @Get()
  async getAllRoomsRequest(): Promise<RoomResponseDto[]> {
    return await this.service.getAllRooms();
  }

  @Get(':id')
  async getRoomById(
    @Param('roomId', ParseIntPipe) id: number,
  ): Promise<RoomResponseDto> {
    return await this.service.getRoomById(id);
  }

  @Put(':roomsId/set-roomType/:room-type')
  async setRoomType(@Param('roomsId', ParseIntPipe) roomsId: number, @Param('room-type', ParseIntPipe) roomType: RoomsType): Promise<void>{

  }
}

export default RoomsController;
