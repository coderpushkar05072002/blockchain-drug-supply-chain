import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { IS_PUBLIC_KEY, ROLES_KEY } from '@/common/decorators/auth.decorator';
import { UserRoleEnum } from '@/types/auth.type';
import { IUserToken } from '@/types/auth.type';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    // Check for Public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) return true;

    // Get Allowed Roles from Metadata
    const allowedRoles = this.reflector.getAllAndOverride<UserRoleEnum[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Not Checks
    if (!allowedRoles || allowedRoles.length === 0) {
      return true;
    }

    // Get User from Request
    const user: IUserToken = context.switchToHttp().getRequest().user;
    if (!user) throw new ForbiddenException('Access Denied: Not authenticated');

    // Checks Role
    if (!allowedRoles.includes(user.role))
      throw new ForbiddenException('Access Denied: Forbidden');

    return true;
  }
}
