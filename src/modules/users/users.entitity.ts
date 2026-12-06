import { Entity, PrimaryGeneratedColumn, Column, OneToOne } from 'typeorm';

import Room from '../rooms/rooms.entity.js';

Entity();
class User {
  @PrimaryGeneratedColumn()
  id: number;
  @Column({ unique: true })
  email: string;
  @Column()
  password: string;
  @Column()
  phone: string;
  @OneToOne((): typeof Room => Room)
  room: Room;
  @Column()
  active: boolean;
}

export default User;
