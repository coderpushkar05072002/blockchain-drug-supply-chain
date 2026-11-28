import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: './src/db/schema.prisma',
  datasource: {
    url: env('POSTGRESQL_URI'),
  },
  migrations: {
    path: 'src/db/migrations',
  },
});
