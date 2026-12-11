import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
} from 'typeorm';

import Room from '../rooms/rooms.entity.js';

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
  @Column({ default: true })
  active: boolean;
}

export default User;
