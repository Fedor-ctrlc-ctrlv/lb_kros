import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';

import { LoggerService } from './logger.service';

export const loggingInterceptor: HttpInterceptorFn = (
  request,
  next,
) => {
  const path = request.url.split(/[?#]/)[0];

  if (
    !path.startsWith('/api/') ||
    path === '/api/v1/client-logs'
  ) {
    return next(request);
  }

  const logger = inject(LoggerService);
  const started = performance.now();

  const safePath =
    /^\/[a-zA-Z0-9/_-]*$/.test(path) && path.length <= 240
      ? path
      : '/api/other';

  const duration = () =>
    Math.min(
      86_400_000,
      Math.round(performance.now() - started),
    );

  const requestId = (value: string | null) =>
    value && /^[a-f0-9]{32}$/.test(value)
      ? value
      : undefined;

  return next(request).pipe(
    tap({
      next: (event) => {
        if (
          !(event instanceof HttpResponse) ||
          ['GET', 'HEAD', 'OPTIONS'].includes(request.method)
        ) {
          return;
        }

        logger.send({
          event: 'api_action',
          level: 'INFO',
          path: safePath,
          method: request.method,
          status: event.status,
          duration_ms: duration(),
          request_id: requestId(
            event.headers.get('X-Request-ID'),
          ),
        });
      },

      error: (error: unknown) => {
        if (!(error instanceof HttpErrorResponse)) return;

        logger.send({
          event: 'api_error',
          level:
            error.status === 0 || error.status >= 500
              ? 'ERROR'
              : 'WARN',
          path: safePath,
          method: request.method,
          status: error.status,
          duration_ms: duration(),
          request_id: requestId(
            error.headers.get('X-Request-ID'),
          ),
        });
      },
    }),
  );
};