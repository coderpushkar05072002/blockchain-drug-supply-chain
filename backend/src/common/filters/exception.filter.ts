import {
  ArgumentsHost,
  Catch,
  ExceptionFilter as ExceptionFilterBase,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@/db/generated/client/client';
import { FastifyReply } from 'fastify';
import { errorMessage } from '@/utils/helper.utils';
import { ApiErrorResponse } from '@/types/api.type';

@Catch()
export class ExceptionFilter implements ExceptionFilterBase {
  private readonly logger = new Logger(ExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost): FastifyReply {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<FastifyReply>();

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.sendPrismaError(res, exception);
    }

    // Check if exception is an instance of HttpException
    const isHttpException = exception instanceof HttpException;

    // Extract status code
    let statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Extract error message
    const message = errorMessage(exception);

    // If error code not present in message
    if (!message.includes('::')) {
      return res.status(statusCode).send({
        success: false,
        statusCode,
        message,
      } as ApiErrorResponse);
    }

    const [code, msg] = message.split('::');
    statusCode = Number(code) || 500;

    // Print Exception
    this.logger.error(exception);

    // Send response
    return res.status(statusCode).send({
      success: false,
      statusCode,
      message: msg,
    } as ApiErrorResponse);
  }

  private sendPrismaError(
    res: FastifyReply,
    exception: Prisma.PrismaClientKnownRequestError,
  ): FastifyReply {
    if (exception.code === 'P2002') {
      const target = (exception as any).meta?.driverAdapterError?.cause
        ?.constraint?.index;

      const field = target ?? 'value';

      return res.status(409).send({
        success: false,
        statusCode: 409,
        message: `${field} is already in use.`,
      } as ApiErrorResponse);
    }

    if (exception.code === 'P2025') {
      return res.status(404).send({
        success: false,
        statusCode: 404,
        message: 'Record not found.',
      } as ApiErrorResponse);
    }

    if (exception.code === 'P2003') {
      return res.status(409).send({
        success: false,
        statusCode: 409,
        message: 'This record is still referenced and cannot be removed.',
      } as ApiErrorResponse);
    }

    this.logger.error(exception);
    return res.status(500).send({
      success: false,
      statusCode: 500,
      message: 'Database request failed.',
    } as ApiErrorResponse);
  }
}
