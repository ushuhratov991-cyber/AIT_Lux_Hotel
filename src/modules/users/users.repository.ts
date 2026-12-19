import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';

import User from './users.entity.js';

@Injectable()
class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
  ) {}

  async createUser(user: User): Promise<User> {
    return this.repo.save(user);
  }

  async updateUserFields(
    id: number,
    fields: Pick<User, 'name' | 'phone'>,
  ): Promise<boolean> {
    const result = await this.repo.update({ id, active: true }, fields);

    return (result.affected ?? 0) > 0;
  }

  async findAllActiveUsers(): Promise<User[]> {
    return this.repo.find({
      where: { active: true },
      relations: {
        room: true,
      },
    });
  }

  async findUserById(id: number): Promise<User | null> {
    return this.repo.findOne({
      where: { id },
      relations: { room: true },
    });
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return this.repo.findOne({ where: { email } });
  }

  async findUserByRoomId(roomId: number): Promise<User | null> {
    return this.repo.findOne({
      where: { room: { id: roomId } },
      relations: { room: true },
    });
  }

  async linkRoom(userId: number, roomId: number): Promise<boolean> {
    const result = await this.repo.update(
      { id: userId, active: true, room: IsNull() },
      { room: { id: roomId } },
    );

    return (result.affected ?? 0) > 0;
  }

  async deleteUserById(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}

export default UsersRepository;
