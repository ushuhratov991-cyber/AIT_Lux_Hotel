import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import Room from './rooms.entity.js';
import { RoomsType } from './enum/room.enum.js';

@Injectable()
class RoomsRepository {
  constructor(
    @InjectRepository(Room)
    private readonly repo: Repository<Room>,
  ) {}

  async createRoom(room: Room): Promise<Room> {
    return this.repo.save(room);
  }

  async updateRoomType(id: number, type: RoomsType): Promise<boolean> {
    const result = await this.repo.update({ id }, { type });
    return (result.affected ?? 0) > 0;
  }

  async findAllRooms(): Promise<Room[]> {
    return this.repo.find();
  }

  async findFreeRooms(): Promise<Room[]> {
    return this.repo.find({ where: { isBooked: false } });
  }

  async findRoomById(id: number): Promise<Room | null> {
    return this.repo.findOneBy({ id });
  }

  async findRoomByNumber(number: number): Promise<Room | null> {
    return this.repo.findOneBy({ number }); //304
  }

  async markAsBooked(id: number): Promise<boolean> {
    const result = await this.repo.update(
      { id, isBooked: false },
      { isBooked: true },
    );

    return (result.affected ?? 0) > 0;
  }

  async markAsFree(id: number): Promise<void> {
    await this.repo.update({ id }, { isBooked: false });
  }

  async deleteRoomById(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}
export default RoomsRepository;
