import { IsPhoneNumber, Length, Matches, IsOptional } from 'class-validator';
export class UpdateUsersDto {
  @IsOptional()
  @Length(2, 30)
  @Matches(/^[A-Za-z\-' ]+$/, {
    message:
      'Name should contain only capital and small letters,space, dashes and apostrophes',
  })
  newName?: string;

  @IsOptional()
  @IsPhoneNumber()
  newPhone?: string;
}
