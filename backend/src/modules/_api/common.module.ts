// src/common/common.module.ts
import { Module } from '@nestjs/common';
import { RedisModule } from '@/config/redis.module';
import { DatabaseModule } from '@/db/db.module';
import { EncryptionUtil } from '@/utils/encryption.util';

@Module({
  imports: [DatabaseModule, RedisModule],
  providers: [EncryptionUtil],
  exports: [EncryptionUtil, DatabaseModule, RedisModule],
})
export class CommonModule {}
