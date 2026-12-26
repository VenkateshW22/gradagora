import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { ApiError } from '@gradagora/contracts';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { JsonLoggerService } from '../logger/json-logger.service';
import {
  CORRELATION_ID_HEADER,
  getCorrelationId,
  type RequestWithCorrelation,
} from '../middleware/correlation-id.middleware';

function statusToErrorCode(status: number): string {
  const statusMap = HttpStatus as unknown as Record<number, string | undefined>;
  return statusMap[status] ?? 'HTTP_ERROR';
}

@Catch()
export class Rfc7807ExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithCorrelation>();

    const correlationId =
      request.correlationId ??
      getCorrelationId() ??
      request.header(CORRELATION_ID_HEADER) ??
      'req_unknown';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';

    if (exception instanceof ZodError) {
      statusCode = HttpStatus.BAD_REQUEST;
      error = 'VALIDATION_ERROR';
      message = exception.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        error = statusToErrorCode(statusCode);
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;
        error =
          typeof resp.error === 'string' && resp.error.trim().length > 0
            ? resp.error.toUpperCase().replace(/\s+/g, '_')
            : statusToErrorCode(statusCode);
        if (Array.isArray(resp.message)) {
          message = resp.message.join('; ');
        } else if (typeof resp.message === 'string') {
          message = resp.message;
        } else {
          message = exception.message;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.path}: ${exception.message}`,
        exception.stack,
        Rfc7807ExceptionFilter.name,
      );
    }

    const body: ApiError = {
      statusCode,
      error,
      message,
      correlationId,
    };

    response.setHeader(CORRELATION_ID_HEADER, correlationId);
    response.status(statusCode).json(body);
  }
}
