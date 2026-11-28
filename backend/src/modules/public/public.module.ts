import { Module } from '@nestjs/common';
import { PublicController } from '@/modules/public/public.controller';
import { PublicService } from '@/modules/public/public.service';
import { CommonModule } from '@/modules/_api/common.module';

@Module({
  imports: [CommonModule],
  controllers: [PublicController],
  providers: [PublicService],
})
export class PublicModule {}
