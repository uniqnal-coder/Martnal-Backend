import type { ErrorCode } from '@martnal/shared';

/**
 * The only error type the domain and application layers throw. It knows nothing about
 * HTTP; the presentation layer maps `code` to a status (see ApiErrorFilter).
 */
export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'DomainError';
  }

  static unauthenticated(message = 'Sign in to continue'): DomainError {
    return new DomainError('unauthenticated', message);
  }

  static forbidden(message = 'You are not allowed to do this'): DomainError {
    return new DomainError('forbidden', message);
  }

  static notFound(message = 'Not found'): DomainError {
    return new DomainError('not_found', message);
  }

  static invalid(message: string, details?: unknown): DomainError {
    return new DomainError('validation_failed', message, details);
  }

  static conflict(message: string, details?: unknown): DomainError {
    return new DomainError('conflict', message, details);
  }

  static unavailable(message: string): DomainError {
    return new DomainError('service_unavailable', message);
  }
}
