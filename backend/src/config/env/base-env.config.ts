
import {
  validBooleanSchema,
  validEmailSchema,
  validStringSchema,
} from '@/common/validation/validate.zod';
import { z } from 'zod';

// ENV MODE
const ENV_MODE = ['development', 'production', 'test'];

// Base Environment Configuration
export const baseEnvConfigSchema = z.object({
  // System
  PORT: z
    .string()
    .default('3000')
    .transform((port) => Number(port)),
  NODE_ENV: z
    .string()
    .default(ENV_MODE[0])
    .refine((env) => ENV_MODE.includes(env), {
      error: 'Invalid environment mode',
    }),

  API_URL: validStringSchema({ min: 1 }),
  CLIENT_WEB_URL: validStringSchema({ min: 1 }),
  CLIENT_ADMIN_URL: validStringSchema({ min: 1 }),

  // Databases
  POSTGRESQL_URI: validStringSchema({ min: 1 }),
  REDIS_URI: validStringSchema({ min: 1 }),

  // Seed
  DATA_SEED: validBooleanSchema(),
  SUPER_ADMIN_EMAIL: validEmailSchema(),
  SUPER_ADMIN_PASSWORD: validStringSchema({ min: 1 }),

  // Cors: Allowed Origins (comma separated)
  CORS_ALLOWED_ORIGINS: validStringSchema({ min: 1 }).transform((origins) =>
    origins.split(',').map((origin) => origin.trim()),
  ),

  // Blockchain Configuration
  BLOCKCHAIN_RPC_URL: validStringSchema({ min: 1 }),
  BLOCKCHAIN_CHAIN_ID: z
    .string()
    .default('11155111')
    .transform((v) => Number(v)),
  BLOCKCHAIN_CONTRACT_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/, {
      error: 'Invalid blockchain contract address',
    }),
  BLOCKCHAIN_PRIVATE_KEY: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/, {
      error: 'Invalid blockchain private key',
    }),

  // Security Keys
  SUPER_SECRET_KEY: validStringSchema({ length: 64 }),
  SESSION_TOKEN_EXPIRATION: z
    .string()
    .refine((v) => Number(v) > 0, {
      error: 'Provide a valid session token expiration time in days (Number)',
    })
    .transform((v) => Number(v) * 24 * 60 * 60 * 1000),
});
