import { IsEmail, Length, Matches, IsPhoneNumber } from 'class-validator';
export class CreateUserDto {
  @Length(2, 30)
  @Matches(/^[A-Za-z\-' ]+$/, {
    message:
      'Name can contain: (capital and small characters, space, dashes and apostrophes)',
  })
  name: string;

  @IsEmail()
  email: string;

  @Length(8, 20)
  @Matches(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).+$/, {
    message:
      'Password should contain at least one digit, one capital letter and one small letter',
  })
  password: string;

  @Matches(/^\+[1-9]\d{6,14}$/)
  phone: string;
}
