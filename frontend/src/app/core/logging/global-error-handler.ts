import {
  ErrorHandler,
  Injectable,
  Injector,
  inject,
} from '@angular/core';

import { LoggerService } from './logger.service';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);

  handleError(error: unknown): void {
    console.error(error);

    const candidate =
      error instanceof Error ? error.name : 'UnknownError';

    const errorType =
      /^[a-zA-Z0-9_.-]{1,80}$/.test(candidate)
        ? candidate
        : 'UnknownError';

    try {
      this.injector.get(LoggerService).send({
        event: 'unhandled_error',
        level: 'ERROR',
        error_type: errorType,
      });
    } catch {
    }
  }
}