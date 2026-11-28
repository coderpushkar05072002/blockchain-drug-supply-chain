import { Injectable } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import Redis from 'ioredis';

const INCREMENT_SCRIPT = `
local hitKey = KEYS[1]
local blockKey = KEYS[2]
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDuration = tonumber(ARGV[3])

local blocked = redis.call('PTTL', blockKey)
if blocked > 0 then
  local hits = tonumber(redis.call('GET', hitKey) or '0')
  local hitTtl = redis.call('PTTL', hitKey)
  if hitTtl < 0 then hitTtl = 0 end
  return { hits, hitTtl, 1, blocked }
end

local hits = redis.call('INCR', hitKey)
local hitTtl = redis.call('PTTL', hitKey)
if hits == 1 or hitTtl < 0 then
  redis.call('PEXPIRE', hitKey, ttl)
  hitTtl = ttl
end

local isBlocked = 0
local blockTtl = 0
if hits > limit then
  local blockMs = blockDuration
  if blockMs <= 0 then blockMs = ttl end
  redis.call('SET', blockKey, '1', 'PX', blockMs)
  isBlocked = 1
  blockTtl = blockMs
end

return { hits, hitTtl, isBlocked, blockTtl }
`;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<Awaited<ReturnType<ThrottlerStorage['increment']>>> {
    const hitKey = `throttle:${throttlerName}:${key}`;
    const blockKey = `${hitKey}:block`;
    const result = (await this.redis.eval(
      INCREMENT_SCRIPT,
      2,
      hitKey,
      blockKey,
      String(ttl),
      String(limit),
      String(blockDuration),
    )) as [number, number, number, number];

    const [hits, hitTtl, blocked, blockTtl] = result.map((value) =>
      Number(value),
    );

    return {
      totalHits: hits,
      timeToExpire: Math.max(0, Math.ceil(hitTtl / 1000)),
      isBlocked: blocked === 1,
      timeToBlockExpire: Math.max(0, Math.ceil(blockTtl / 1000)),
    };
  }
}
