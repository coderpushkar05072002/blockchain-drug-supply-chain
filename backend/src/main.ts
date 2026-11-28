import { NestFactory } from '@nestjs/core';
import { AppModule } from '@/app.module';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { fastifyMultipart } from '@fastify/multipart';
import { ENV } from './config/env.validation';
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor';
import { ExceptionFilter } from '@/common/filters/exception.filter';
import { Logger } from '@nestjs/common';

// Logger
const logger = new Logger('MainApp');

// Nest App with Fastify
async function App() {
  const LOGGER = true;

  // Create Nest Application with Fastify Adapter
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      // 100 MB
      bodyLimit: 100 * 1024 * 1024,
      trustProxy: true,
    }),
    {
      logger: LOGGER
        ? ['error', 'fatal', 'warn', 'debug', 'verbose', 'log']
        : false,
    },
  );

  // Multipart Form Data
  await app.register(fastifyMultipart, {
    limits: {
      // 100MB
      fileSize: 100 * 1024 * 1024,
    },
  });

  // Enabling CORS
  app.enableCors({
    origin: (origin, cb) => {
      // Allow All Origins in Development
      if (
        origin === undefined ||
        ENV.SYSTEM.NODE_ENV === 'development' ||
        ENV.CORS.ALLOWED_ORIGINS.includes(origin)
      ) {
        return cb(null, true);
      }
      return cb(new Error('Access Denied: Not allowed by CORS Policy'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Global
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new ExceptionFilter());

  // Start the Server
  const PORT = ENV.SYSTEM.PORT;
  await app.listen(PORT, '0.0.0.0', () => {
    logger.log(
      `Server Running as [${ENV.SYSTEM.NODE_ENV}] @ http://localhost:${PORT}`,
    );
  });
}

// Starting the Server
App().catch((err) => {
  logger.error('ERROR WHILE STARTING THE SERVER:', err?.message ?? err);
  if (err?.stack) logger.error(err.stack);
});
