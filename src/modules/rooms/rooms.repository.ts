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

  // Returns true if a room was changed
  async updateRoom(
    where: FindOptionsWhere<Room>,
    fields: Partial<Room>,
  ): Promise<boolean> {
    const result = await this.repo.update(where, fields);

    return (result.affected ?? 0) > 0;
  }

  // Returns true if a room was deleted
  async deleteRoom(where: FindOptionsWhere<Room>): Promise<boolean> {
    const result = await this.repo.delete(where);

    return (result.affected ?? 0) > 0;
  }
}
export default RoomsRepository;
