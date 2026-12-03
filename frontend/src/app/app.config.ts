import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { loggingInterceptor } from './core/logging/logging.interceptor';
import { GlobalErrorHandler } from './core/logging/global-error-handler';
import { LoggerService } from './core/logging/logger.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),

    {
      provide: ErrorHandler,
      useClass: GlobalErrorHandler,
    },

    provideRouter(routes),

    provideHttpClient(
      withInterceptors([
        loggingInterceptor,
        authInterceptor,
      ]),
    ),

    provideAppInitializer(() => {
      inject(LoggerService).send({
        event: 'app_started',
        level: 'INFO',
      });
    }),
  ],
};