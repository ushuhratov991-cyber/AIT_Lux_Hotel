import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { UserRole } from '../../users/enum/user-role.enum.js';

@Injectable()
class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest();

    return user.userType === UserRole.ADMIN;
  }
}

export default AdminGuard;
