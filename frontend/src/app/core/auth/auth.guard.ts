import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.ensureUser().pipe(
    map((user) =>
      user
        ? true
        : router.createUrlTree(['/login']),
    ),
    catchError((error: unknown) =>
      of(
        router.createUrlTree(['/login'], {
          queryParams: {
            reason:
              error instanceof HttpErrorResponse &&
              error.status === 401
                ? 'expired'
                : 'unavailable',
          },
        }),
      ),
    ),
  );
};