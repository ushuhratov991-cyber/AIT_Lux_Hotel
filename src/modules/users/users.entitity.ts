import { Entity, PrimaryGeneratedColumn, Column, OneToOne } from 'typeorm';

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
  @Column()
  room: number;
  @Column()
  active: boolean;
}

export default User;
