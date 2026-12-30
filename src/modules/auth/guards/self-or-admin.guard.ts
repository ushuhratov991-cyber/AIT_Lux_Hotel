import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

import { UserRole } from '../../users/enum/user-role.enum.js';

@Injectable()
class SelfOrAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, params } = context.switchToHttp().getRequest();

    const targetedId: number = Number(params.userId ?? params.id);

    return user.id === targetedId || user.userType === UserRole.ADMIN;
  }
}

export default SelfOrAdminGuard;
