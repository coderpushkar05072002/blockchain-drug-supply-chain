import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnApplicationShutdown,
  Provider,
} from '@nestjs/common';
import Redis from 'ioredis';
import { ENV } from '@/config/env.validation';

export const REDIS_CLIENT = 'REDIS_CLIENT';

const logger = new Logger('RedisModule');

const RedisProvider: Provider = {
  provide: REDIS_CLIENT,
  useFactory: () => {
    if (ENV.SYSTEM.NODE_ENV === 'test') return null;

    const client = new Redis(ENV.DB.REDIS_URI, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
    });

    client.on('error', (error: Error) => {
      logger.error(
        `Redis error: ${error.message}. Shutting the server down...`,
      );
      process.exit(1);
    });

    client.on('connect', () => {
      logger.log('Redis connected');
    });

    client.on('end', () => {
      logger.error('Redis disconnected');
    });

    client.on('reconnecting', () => {
      logger.error('Redis reconnecting');
    });

    return client;
  },
};

@Injectable()
class RedisLifecycle implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis | null) {}

  async onApplicationShutdown() {
    if (!this.redis) return;
    await this.redis.quit();
  }
}

@Global()
@Module({
  providers: [RedisProvider, RedisLifecycle],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
