import { IsOptional, Length, Matches, IsPhoneNumber } from 'class-validator';

export class UpdateUsersDto {
  @IsOptional()
  @Length(2, 30)
  @Matches(/^[A-Za-z\-` ].+$/, {
    message:
      'Name should contain only capital, lower letters, space, dashes, and apostrophe!',
  })
  newName?: string;
  @IsOptional()
  @IsPhoneNumber()
  newPhone?: string;
}
