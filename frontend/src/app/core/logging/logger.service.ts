import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { timeout } from 'rxjs';

export interface ClientLog {
  event:
    | 'app_started'
    | 'api_action'
    | 'api_error'
    | 'unhandled_error';

  level: 'INFO' | 'WARN' | 'ERROR';

  path?: string;
  method?: string;
  status?: number;
  duration_ms?: number;
  request_id?: string;
  error_type?: string;
}

@Injectable({ providedIn: 'root' })
export class LoggerService {
  private readonly http = new HttpClient(inject(HttpBackend));

  private windowStarted = Date.now();
  private count = 0;

  send(event: ClientLog): void {
    if (Date.now() - this.windowStarted >= 60_000) {
      this.windowStarted = Date.now();
      this.count = 0;
    }

    if (++this.count > 30) return;

    const pathname = window.location.pathname;

    const page =
      /^\/(hosts|analyses|policies|reports|login|overview)(\/\d+)?\/?$/.test(
        pathname,
      )
        ? pathname
        : '/other';

    this.http
      .post<void>('/api/v1/client-logs', {
        ...event,
        page,
        client_time: new Date().toISOString(),
      })
      .pipe(timeout(3000))
      .subscribe({
        error: () => {
        },
      });
  }
}