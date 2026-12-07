import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { RoomsType } from './enum/room.enum.js';

@Entity()
class Room {
  @PrimaryGeneratedColumn()
  id: number;
  @Column()
  number: number;  //nomer
  @Column()
  numberOfRooms: number; // kolichestvo komnat
  @Column({type: 'enum', enum: RoomsType})
  type: RoomsType;
  @Column()
  pricePerNight: number;
  @Column({default: false})
  isBooked: boolean;
}

export default Room;
