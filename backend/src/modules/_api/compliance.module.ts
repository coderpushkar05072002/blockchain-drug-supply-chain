import { Module } from '@nestjs/common';
import { ComplianceService } from '@/modules/_api/compliance.service';
import { CommonModule } from '@/modules/_api/common.module';

@Module({
  imports: [CommonModule],
  providers: [ComplianceService],
  exports: [ComplianceService],
})
export class ComplianceModule {}
