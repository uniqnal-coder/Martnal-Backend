import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError, ErrorCode } from '@martnal/shared';
import type { Response } from 'express';
import { DomainError } from '../domain/domain-error';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  validation_failed: HttpStatus.BAD_REQUEST,
  unauthenticated: HttpStatus.UNAUTHORIZED,
  forbidden: HttpStatus.FORBIDDEN,
  not_found: HttpStatus.NOT_FOUND,
  conflict: HttpStatus.CONFLICT,
  rate_limited: HttpStatus.TOO_MANY_REQUESTS,
  service_unavailable: HttpStatus.SERVICE_UNAVAILABLE,
  internal: HttpStatus.INTERNAL_SERVER_ERROR,
};

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'validation_failed',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'validation_failed',
  429: 'rate_limited',
  503: 'service_unavailable',
};

/** Every error leaves the API as `{ code, message, details? }` (see @martnal/shared ApiError). */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const requestId = http.getRequest<{ id?: string }>()?.id;
    const { status, body } = this.toApiError(exception);
    if (status >= 500) {
      this.logger.error(
        `${requestId ?? '-'} ${exception instanceof Error ? (exception.stack ?? exception.message) : String(exception)}`,
      );
    }
    // The request id lets support find the log line of a failed request.
    response.status(status).json(requestId ? { ...body, requestId } : body);
  }

  toApiError(exception: unknown): { status: number; body: ApiError } {
    if (exception instanceof DomainError) {
      return {
        status: STATUS_BY_CODE[exception.code],
        body: { code: exception.code, message: exception.message, details: exception.details },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      const raw = typeof res === 'string' ? res : (res as { message?: unknown }).message;
      // ValidationPipe puts the list of problems in `message`.
      const details = Array.isArray(raw) ? raw : undefined;
      const message = Array.isArray(raw)
        ? 'Some fields are invalid'
        : typeof raw === 'string'
          ? raw
          : exception.message;
      return {
        status,
        body: {
          code: CODE_BY_STATUS[status] ?? (status >= 500 ? 'internal' : 'validation_failed'),
          message,
          details,
        },
      };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { code: 'internal', message: 'Something went wrong' },
    };
  }
}
