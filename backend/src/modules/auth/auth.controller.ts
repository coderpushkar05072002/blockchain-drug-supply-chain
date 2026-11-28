import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Public } from '@/common/decorators/auth.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import {
  BodyValidator,
  QueryValidator,
} from '@/common/decorators/validator.decorator';
import { BaseController } from '@/modules/_api/base.controller';
import { AuthService } from '@/modules/auth/auth.service';
import {
  acceptInvitationSchema,
  invitationPreviewQuerySchema,
  loginSchema,
} from '@/common/validation/_index.zod';
import type {
  AcceptInvitationInput,
  InvitationPreviewQuery,
  LoginInput,
} from '@/common/validation/_index.zod';
import type { IUserToken } from '@/types/auth.type';

const authLimit = { default: { limit: 10, ttl: 60_000 } };

@Controller()
export class AuthController extends BaseController {
  constructor(private readonly authService: AuthService) {
    super();
  }

  @Post('login')
  @Public()
  @Throttle(authLimit)
  async login(@BodyValidator(loginSchema) body: LoginInput) {
    const data = await this.authService.login(body.email, body.password);
    return this.ok({ message: 'Login successful.', data });
  }

  @Get('me')
  @SkipThrottle()
  async me(@CurrentUser() user: IUserToken) {
    const data = await this.authService.me(user.id);
    return this.ok({ data });
  }

  @Get('invitations/preview')
  @Public()
  @Throttle(authLimit)
  async previewInvitation(
    @QueryValidator(invitationPreviewQuerySchema) query: InvitationPreviewQuery,
  ) {
    const data = await this.authService.previewInvitation(query.token);
    return this.ok({ data });
  }

  @Get('invitations')
  @SkipThrottle()
  async myInvitations(@CurrentUser() user: IUserToken) {
    const data = await this.authService.listMyInvitations(user.id);
    return this.ok({ data });
  }

  @Post('invitations/:id/accept')
  @Throttle(authLimit)
  async acceptById(
    @CurrentUser() user: IUserToken,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const data = await this.authService.acceptInvitationById(id, user.id);
    return this.ok({ message: 'Invitation accepted.', data });
  }

  @Post('invitations/accept')
  @Public()
  @Throttle(authLimit)
  async accept(
    @BodyValidator(acceptInvitationSchema) body: AcceptInvitationInput,
    @CurrentUser() user?: IUserToken,
  ) {
    const data = await this.authService.acceptInvitation(body, user?.id);
    return this.ok({ message: 'Invitation accepted.', data });
  }
}
