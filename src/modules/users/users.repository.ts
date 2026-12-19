import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';

import User from './users.entity.js';

@Injectable()
class UsersRepository {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
  ) {}

  async createUser(user: User): Promise<User> {
    return this.repo.save(user);
  }

  async findAllActiveUsers(): Promise<User[]> {
    return this.repo.find({
      where: { active: true },
      relations: { room: true },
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

  // Returns true if a user was changed
  async updateUser(
    where: FindOptionsWhere<User>,
    fields: Partial<User>,
  ): Promise<boolean> {
    const result = await this.repo.update(where, fields);

    return (result.affected ?? 0) > 0;
  }

  async deleteUserById(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}

export default UsersRepository;
