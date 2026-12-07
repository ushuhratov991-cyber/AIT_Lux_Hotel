import { RoomsType } from "../../enum/room.enum.js";

export class CreateRoomDto{
    number: number;
    numberOfRooms: number;
    type: RoomsType;
    pricePerNight: number;
}

