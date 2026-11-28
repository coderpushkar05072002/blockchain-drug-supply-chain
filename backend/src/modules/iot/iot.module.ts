import { Module } from '@nestjs/common';
import { IotController } from './iot.controller';
import { IotService } from './iot.service';
import { CommonModule } from '../_api/common.module';
import { ComplianceModule } from '@/modules/_api/compliance.module';

@Module({
  imports: [CommonModule, ComplianceModule],
  controllers: [IotController],
  providers: [IotService],
  exports: [IotService],
})
export class IotModule {}
