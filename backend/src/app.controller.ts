import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Public } from '@/common/decorators/auth.decorator.js';
import { BaseController } from './modules/_api/base.controller.js';

@Controller()
export class AppController extends BaseController {
  constructor(private readonly appService: AppService) {
    super();
  }

  @Get()
  @Public()
  getHealth() {
    return this.ok({
      message: 'Health check successful',
      data: this.appService.getHealth(),
    });
  }
}
