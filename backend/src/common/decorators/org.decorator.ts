import {
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { IOrgContext } from '@/types/org.type';

export const CurrentOrg = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): IOrgContext => {
    const req = ctx.switchToHttp().getRequest<{ orgContext?: IOrgContext }>();

    if (!req.orgContext) {
      throw new ForbiddenException('Organization context is required');
    }

    return req.orgContext;
  },
);
