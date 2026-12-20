import { HttpException, HttpStatus } from '@nestjs/common';

export class BookingConflictException extends HttpException {
  constructor(message: string) {
    super(`Booking error: ${message}`, HttpStatus.CONFLICT);
  }
}
