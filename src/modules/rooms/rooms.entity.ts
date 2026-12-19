import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { RoomsType } from './enum/room.enum.js';

@Entity()
class Room {
  @PrimaryGeneratedColumn()
  id: number;
  @Column({ unique: true })
  number: number; //nomer
  @Column()
  numberOfRooms: number; // kolichestvo komnat
  @Column({ type: 'enum', enum: RoomsType })
  type: RoomsType;
  @Column({
    type: 'decimal',
    precision: 7,
    scale: 2,
  })
  pricePerNight: number;
  @Column({ default: false })
  isBooked: boolean;
}

export default Room;
