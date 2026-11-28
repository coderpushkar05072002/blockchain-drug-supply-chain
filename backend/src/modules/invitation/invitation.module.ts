import { Module } from '@nestjs/common';
import { InvitationService } from '@/modules/invitation/invitation.service';
import { ComplianceModule } from '@/modules/_api/compliance.module';
import { CommonModule } from '@/modules/_api/common.module';

@Module({
  imports: [CommonModule, ComplianceModule],
  providers: [InvitationService],
  exports: [InvitationService],
})
export class InvitationModule {}
