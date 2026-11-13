import type { ErrorResponse } from '@limy/contracts';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

const CODE_BY_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

/**
 * Uniform error envelope: { error: { code, message, requestId } }.
 * Unknown errors become a generic 500 — stack traces and internals are logged, never returned.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = typeof req.id === 'string' ? req.id : undefined;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      const obj =
        typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
      code = typeof obj.code === 'string' ? obj.code : (CODE_BY_STATUS[status] ?? 'ERROR');
      message = typeof obj.message === 'string' ? obj.message : exception.message;
      if (status === HttpStatus.TOO_MANY_REQUESTS && code === 'RATE_LIMITED') {
        message = 'Too many requests. Please wait a moment and try again.';
      }
      if (Array.isArray(obj.message) || obj.issues) details = obj.issues ?? obj.message;
    } else {
      this.logger.error({ err: exception, requestId }, 'Unhandled error');
    }

    const payload: ErrorResponse = {
      error: { code, message, requestId, ...(details ? { details } : {}) },
    };
    res.status(status).json(payload);
  }
}
