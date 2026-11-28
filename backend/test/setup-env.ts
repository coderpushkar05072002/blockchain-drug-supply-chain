import { config } from 'dotenv';

config();

const defaults: Record<string, string> = {
  NODE_ENV: 'test',
  PORT: '5000',
  API_URL: 'http://localhost:5000',
  CLIENT_WEB_URL: 'http://localhost:3000',
  CLIENT_ADMIN_URL: 'http://localhost:3000',
  POSTGRESQL_URI: 'postgresql://test:test@127.0.0.1:5432/pharma_trace_test',
  REDIS_URI: 'redis://127.0.0.1:6379',
  CORS_ALLOWED_ORIGINS: 'http://localhost:3000',
  SUPER_SECRET_KEY: 'a'.repeat(64),
  SESSION_TOKEN_EXPIRATION: '7',
  DATA_SEED: 'false',
};

for (const [key, value] of Object.entries(defaults)) {
  if (!process.env[key]) process.env[key] = value;
}
