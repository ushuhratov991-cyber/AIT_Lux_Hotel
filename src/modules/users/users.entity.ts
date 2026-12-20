import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
} from 'typeorm';

import Room from '../rooms/rooms.entity.js';
import { UserRole } from './enum/user-role.enum.js';

@Entity()
class User {
  @PrimaryGeneratedColumn()
  id: number;
  @Column()
  name: string;
  @Column({ unique: true })
  email: string;
  @Column()
  password: string;
  @Column()
  phone: string;
  @OneToOne((): typeof Room => Room, { nullable: true })
  @JoinColumn()
  room: Room | null;
    @Column({
    name: 'user_type',
    type: 'enum',
    enum: UserRole,
    default: UserRole.CLIENT,
  })
  userType: UserRole;
  @Column({ default: true })
  active: boolean;
}

export default User;
