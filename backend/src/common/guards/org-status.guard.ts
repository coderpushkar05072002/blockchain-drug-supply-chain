import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  REQUIRES_APPROVED_ORG_KEY,
} from '@/common/decorators/auth.decorator';
import { IOrgContext } from '@/types/org.type';

@Injectable()
export class OrgStatusGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<boolean>(
      REQUIRES_APPROVED_ORG_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required) return true;

    const req = context.switchToHttp().getRequest<{ orgContext?: IOrgContext }>();
    if (!req.orgContext) {
      throw new ForbiddenException('Organization context is required');
    }

    if (req.orgContext.org.status !== 'approved') {
      throw new ForbiddenException(
        'Organization must be approved to perform this action',
      );
    }

    return true;
  }
}
