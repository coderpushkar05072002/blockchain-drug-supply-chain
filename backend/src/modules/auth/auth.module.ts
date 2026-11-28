import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CommonModule } from '../_api/common.module';
import { InvitationModule } from '@/modules/invitation/invitation.module';

@Module({
  imports: [CommonModule, InvitationModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
