import { IsEmail, IsPhoneNumber, Length, Matches } from 'class-validator';

export class CreateUserDto {
  @Length(2, 30)
  @Matches(/^[A-Za-z\-` ].+$/, {
    message:
      'Name should include at least one capital, small letters, space, dashes, and apostrophe!',
  })
  name: string;
  @IsEmail()
  email: string;
  @Length(8, 30)
  @Matches(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).+$/, {
    message:
      'Password should contain at least one Digit, Capital and Lower letters!',
  })
  password: string;
  @IsPhoneNumber()
  phone: string;
}
