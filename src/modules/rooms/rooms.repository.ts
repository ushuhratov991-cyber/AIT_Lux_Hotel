import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';

import Room from './rooms.entity.js';

@Injectable()
class RoomsRepository {
  constructor(
    @InjectRepository(Room)
    private readonly repo: Repository<Room>,
  ) {}

  async createRoom(room: Room): Promise<Room> {
    return this.repo.save(room);
  }

  async findAllRooms(): Promise<Room[]> {
    return this.repo.find();
  }

  async findRoomById(id: number): Promise<Room | null> {
    return this.repo.findOneBy({ id });
  }

  async findRoomByNumber(number: number): Promise<Room | null> {
    return this.repo.findOneBy({ number });
  }

  async deleteRoom(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}
export default RoomsRepository;
