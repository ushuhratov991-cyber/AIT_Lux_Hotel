import { AuthenticationModule } from '@nestjs/authentication';

export const AuthenticationConfig = AuthenticationModule.forRoot({
  accessToken: {
    key: process.env.JWT_SECRET!,
    ttl: '1d',
  },

  refreshToken: false,
});
