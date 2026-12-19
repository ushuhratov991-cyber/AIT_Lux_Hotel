import { HttpException, HttpStatus } from '@nestjs/common';
import { NumericType } from 'typeorm/driver/mongodb/typings.js';

export class EntityNotFoundException extends HttpException {
  constructor(entityTitle: string, id: number) {
    super(`${entityTitle} with id ${id} was not found`, HttpStatus.NOT_FOUND);
  }
}
