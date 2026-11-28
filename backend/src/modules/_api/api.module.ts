import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from '@/common/guards/auth.guard';
import { OrgMemberGuard } from '@/common/guards/org-member.guard';
import { OrgStatusGuard } from '@/common/guards/org-status.guard';
import { OrgTypeGuard } from '@/common/guards/org-type.guard';
import { RolesGuard } from '@/common/guards/role.guard';
import { ThrottlerConfigModule } from '@/config/throttler.module';
import { AdminModule } from '@/modules/admin/admin.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { IotModule } from '@/modules/iot/iot.module';
import { OrgModule } from '@/modules/org/org.module';
import { PublicModule } from '@/modules/public/public.module';
import { CommonModule } from '@/modules/_api/common.module';
import { ThrottlerGuard } from '@nestjs/throttler';
import { EncryptionUtil } from '@/utils/encryption.util';

@Module({
  imports: [
    CommonModule,
    ThrottlerConfigModule,
    AuthModule,
    AdminModule,
    IotModule,
    OrgModule,
    PublicModule,
  ],
  providers: [
    EncryptionUtil,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: OrgMemberGuard },
    { provide: APP_GUARD, useClass: OrgTypeGuard },
    { provide: APP_GUARD, useClass: OrgStatusGuard },
  ],
})
export class ApiModule {}
