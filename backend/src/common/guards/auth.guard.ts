import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import { IS_PUBLIC_KEY } from '@/common/decorators/auth.decorator';
import { validEnumSchema } from '@/common/validation/validate.zod';
import { PrismaService } from '@/db/prisma.service';
import { IUserToken, UserRoleEnum } from '@/types/auth.type';
import { EncryptionUtil } from '@/utils/encryption.util';

const accessTokenSchema = z.object({
  id: z.uuid(),
  role: validEnumSchema(UserRoleEnum, 'role'),
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly encryption: EncryptionUtil,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const req = context.switchToHttp().getRequest<{
      headers?: { authorization?: string };
      user?: IUserToken;
    }>();

    if (isPublic) {
      // Optionally attach the user when a bearer token is present (e.g. accept invite while logged in).
      await this.tryAttachUser(req, { required: false });
      return true;
    }

    await this.tryAttachUser(req, { required: true });
    return true;
  }

  private async tryAttachUser(
    req: {
      headers?: { authorization?: string };
      user?: IUserToken;
    },
    options: { required: boolean },
  ) {
    const header = req.headers?.authorization;

    if (!header) {
      if (options.required) {
        throw new UnauthorizedException(
          'Access Denied: Missing authorization header',
        );
      }
      return;
    }

    const [type, token] = header.split(' ');
    if (type !== 'Bearer' || !token) {
      if (options.required) {
        throw new UnauthorizedException(
          'Access Denied: Invalid authorization token format, use "Bearer <token_string>"',
        );
      }
      return;
    }

    let payload: IUserToken;
    try {
      payload = await this.encryption.verifyJwtToken(token);
    } catch {
      if (options.required) {
        throw new UnauthorizedException(
          'Access Denied: Expired or invalid token',
        );
      }
      return;
    }

    const parsed = accessTokenSchema.safeParse(payload);
    if (!parsed.success) {
      if (options.required) {
        throw new UnauthorizedException(
          'Access Denied: Expired or invalid token',
        );
      }
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: parsed.data.id },
      select: { id: true, role: true, isActive: true },
    });

    if (!user) {
      if (options.required) {
        throw new UnauthorizedException('Access Denied: Account not found');
      }
      return;
    }

    if (!user.isActive) {
      if (options.required) {
        throw new ForbiddenException('Account is not active');
      }
      return;
    }

    req.user = {
      id: user.id,
      role: user.role as UserRoleEnum,
    };
  }
}
