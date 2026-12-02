import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';

import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (
  request,
  next,
) => {
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }

  const auth = inject(AuthService);
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);
  const dialog = inject(MatDialog);

  const isLogin =
    request.url.split('?')[0] === '/api/v1/auth/login';

  const token = isLogin ? null : auth.token();

  const outgoing = token
    ? request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
    : request;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && !isLogin) {
        if (
          error.status === 401 &&
          (auth.token() === token || auth.token() === null)
        ) {
          dialog.closeAll();
          auth.clear();

          if (!router.url.startsWith('/login')) {
            void router.navigate(['/login'], {
              queryParams: { reason: 'expired' },
            });
          }
        } else if (error.status === 403) {
          snackBar.open(
            'Недостаточно прав для этой операции.',
            'Закрыть',
            { duration: 5000 },
          );
        }
      }

      return throwError(() => error);
    }),
  );
};