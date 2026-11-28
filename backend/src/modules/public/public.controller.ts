import { Controller, Get } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Public } from '@/common/decorators/auth.decorator';
import { ParamValidator } from '@/common/decorators/validator.decorator';
import { BaseController } from '@/modules/_api/base.controller';
import { PublicService } from '@/modules/public/public.service';
import { verifyParamSchema } from '@/common/validation/_index.zod';
import type { VerifyParam } from '@/common/validation/_index.zod';

@Controller()
@Public()
export class PublicController extends BaseController {
  constructor(private readonly publicService: PublicService) {
    super();
  }

  @Get('health')
  @SkipThrottle()
  healthCheck() {
    return this.ok({
      message: 'Health check successful',
      data: { healthy: true },
    });
  }

  @Get('verify/:identifier')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async verify(@ParamValidator(verifyParamSchema) params: VerifyParam) {
    const verification = await this.publicService.verify(params.identifier);
    return this.ok({ data: { verification } });
  }
}
