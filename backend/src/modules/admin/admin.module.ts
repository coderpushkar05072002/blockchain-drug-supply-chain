import { Module } from '@nestjs/common';
import { OrganizationAdminController } from '@/modules/admin/organization.controller';
import { OrganizationAdminService } from '@/modules/admin/organization.service';
import { PlatformController } from '@/modules/admin/platform.controller';
import { PlatformService } from '@/modules/admin/platform.service';
import { InvitationModule } from '@/modules/invitation/invitation.module';
import { CommonModule } from '@/modules/_api/common.module';
import { ComplianceModule } from '@/modules/_api/compliance.module';

@Module({
  imports: [CommonModule, ComplianceModule, InvitationModule],
  controllers: [OrganizationAdminController, PlatformController],
  providers: [OrganizationAdminService, PlatformService],
})
export class AdminModule {}
