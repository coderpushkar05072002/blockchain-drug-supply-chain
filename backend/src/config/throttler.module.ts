import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import Redis from 'ioredis';
import { ENV } from '@/config/env.validation';
import { REDIS_CLIENT, RedisModule } from '@/config/redis.module';
import { RedisThrottlerStorage } from '@/config/redis-throttler.storage';

const isTest = ENV.SYSTEM.NODE_ENV === 'test';

@Module({
  imports: [
    RedisModule,
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis | null) => ({
        errorMessage: 'Too many requests. Try again later.',
        throttlers: [
          {
            name: 'default',
            ttl: 60_000,
            limit: isTest ? 10_000 : 100,
          },
        ],
        ...(redis ? { storage: new RedisThrottlerStorage(redis) } : {}),
      }),
    }),
  ],
  exports: [ThrottlerModule],
})
export class ThrottlerConfigModule {}
