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
  UseGuards,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';

import RoomsService from './rooms.service.js';
import AdminGuard from '../auth/guards/admin.guard.js';

import { CreateRoomDto, RoomResponseDto } from './dto/index.js';
import { RoomsType } from './enum/room.enum.js';


@Controller('rooms')
class RoomsController {
  constructor(private readonly service: RoomsService) {}

  @UseGuards(AdminGuard)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async registerRoomRequest(
    @Body() creteRoomDto: CreateRoomDto,
  ): Promise<RoomResponseDto> {
    return await this.service.createRoom(creteRoomDto);
  }

  @Public()
  @Get()
  async getAllRoomsRequest(): Promise<RoomResponseDto[]> {
    return await this.service.getAllRooms();
  }

  @Public()
  @Get(':id')
  async getRoomByIdRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<RoomResponseDto | null> {
    return await this.service.getRoomById(id);
  }

  @UseGuards(AdminGuard)
  @Put(':id/type/:roomType')
  @HttpCode(HttpStatus.NO_CONTENT)
  async setRoomTypeRequest(
    @Param('id', ParseIntPipe) id: number,
    @Param('roomType', new ParseEnumPipe(RoomsType)) roomType: RoomsType,
  ): Promise<void> {
    await this.service.setRoomType(id, roomType);
  }

  @UseGuards(AdminGuard)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteRoomRequest(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    await this.service.deleteRoom(id);
  }
}

export default RoomsController;
