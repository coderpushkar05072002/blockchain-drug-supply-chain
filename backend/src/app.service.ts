import { Injectable } from '@nestjs/common';
import { BaseService } from '@/modules/_api/base.service.js';

@Injectable()
export class AppService extends BaseService {
  // Health Check
  getHealth() {
    return {
      healthy: true,
    };
  }
}
