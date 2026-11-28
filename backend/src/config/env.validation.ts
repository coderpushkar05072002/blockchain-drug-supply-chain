import 'dotenv/config';
import { z } from 'zod';
import { baseEnvConfigSchema } from './env/base-env.config';

// ENV Validation Schema
export const envValidationSchema = baseEnvConfigSchema.transform((data) => {
  return {
    // System Config
    SYSTEM: {
      PORT: data.PORT,
      NODE_ENV: data.NODE_ENV,
    },

    // URLs Config
    URLS: {
      API_URL: data.API_URL,
      CLIENT_WEB_URL: data.CLIENT_WEB_URL,
      CLIENT_ADMIN_URL: data.CLIENT_ADMIN_URL,
    },

    // Databases Config
    DB: {
      REDIS_URI: data.REDIS_URI,
      POSTGRESQL_URI: data.POSTGRESQL_URI,
    },

    SEED: {
      DATA_SEED: data.DATA_SEED,
      SUPER_ADMIN_EMAIL: data.SUPER_ADMIN_EMAIL,
      SUPER_ADMIN_PASSWORD: data.SUPER_ADMIN_PASSWORD,
    },

    // Cors Config
    CORS: {
      ALLOWED_ORIGINS: data.CORS_ALLOWED_ORIGINS,
    },
        // Blockchain Config
    BLOCKCHAIN: {
      RPC_URL: data.BLOCKCHAIN_RPC_URL,
      CHAIN_ID: data.BLOCKCHAIN_CHAIN_ID,
      CONTRACT_ADDRESS: data.BLOCKCHAIN_CONTRACT_ADDRESS,
      PRIVATE_KEY: data.BLOCKCHAIN_PRIVATE_KEY,
    },

    // Security Config
    SECURITY: {
      SUPER_SECRET_KEY: data.SUPER_SECRET_KEY,
      SESSION_TOKEN_EXPIRATION: data.SESSION_TOKEN_EXPIRATION,
    },
  };
});

// Env Type (use z.output to get the transformed type)
export type EnvType = z.output<typeof envValidationSchema>;

// Validated ENV
export const ENV = envValidationSchema.parse(process.env);
