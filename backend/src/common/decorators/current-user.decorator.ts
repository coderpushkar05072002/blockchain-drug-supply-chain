import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { IUserToken } from '@/types/auth.type';

// Returns Current Loggedin User
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest();

    // Return User Token
    return req.user as IUserToken;
  },
);
