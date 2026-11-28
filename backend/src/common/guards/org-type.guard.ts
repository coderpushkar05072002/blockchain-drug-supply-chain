import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrgType } from '@/db/generated/client/client';
import {
  IS_PUBLIC_KEY,
  ORG_TYPES_KEY,
} from '@/common/decorators/auth.decorator';
import { IOrgContext } from '@/types/org.type';

@Injectable()
export class OrgTypeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const allowed = this.reflector.getAllAndOverride<OrgType[]>(ORG_TYPES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!allowed?.length) return true;

    const req = context.switchToHttp().getRequest<{ orgContext?: IOrgContext }>();
    if (!req.orgContext) {
      throw new ForbiddenException('Organization context is required');
    }

    if (!allowed.includes(req.orgContext.org.type)) {
      throw new ForbiddenException(
        'This action is not available for your organization type',
      );
    }

    return true;
  }
}
