import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Observable,
  catchError,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';

import {
  CurrentUser,
  LoginResponse,
  StoredSession,
} from './auth.models';

const STORAGE_KEY = 'linux-audit.session';

function readSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const value = JSON.parse(raw) as StoredSession;

    if (
      typeof value.token === 'string' &&
      value.token &&
      Date.parse(value.expiresAt) > Date.now()
    ) {
      return value;
    }

    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Если хранилище недоступно, сеанс работает только в памяти.
  }

  return null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly session = signal<StoredSession | null>(readSession());
  private readonly profile = signal<CurrentUser | null>(null);

  readonly user = this.profile.asReadonly();

  readonly isAdmin = computed(
    () => this.profile()?.role === 'ADMIN',
  );

  token(): string | null {
    const session = this.session();

    return session && Date.parse(session.expiresAt) > Date.now()
      ? session.token
      : null;
  }

  login(
    username: string,
    password: string,
  ): Observable<CurrentUser> {
    this.clear();

    return this.http.post<LoginResponse>('/api/v1/auth/login', {
      username: username.trim(),
      password,
    }).pipe(
      tap((response) => {
        const expiresAt = Date.parse(response.expires_at);

        if (
          !response.access_token ||
          !Number.isFinite(expiresAt) ||
          expiresAt <= Date.now()
        ) {
          throw new Error('Invalid login response');
        }

        const session: StoredSession = {
          token: response.access_token,
          expiresAt: response.expires_at,
        };

        this.session.set(session);

        try {
          sessionStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(session),
          );
        } catch {
          // Токен остаётся в памяти приложения.
        }
      }),
      switchMap(() => this.refreshUser()),
      catchError((error: unknown) => {
        this.clear();
        return throwError(() => error);
      }),
    );
  }

  ensureUser(): Observable<CurrentUser | null> {
    if (!this.token()) {
      this.clear();
      return of(null);
    }

    const user = this.profile();

    return user ? of(user) : this.refreshUser();
  }

  refreshUser(): Observable<CurrentUser> {
    return this.http.get<CurrentUser>('/api/v1/auth/me').pipe(
      tap((user) => {
        if (
          !user.username ||
          !['ADMIN', 'USER'].includes(user.role)
        ) {
          throw new Error('Invalid user response');
        }

        this.profile.set(user);
      }),
    );
  }

  clear(): void {
    this.session.set(null);
    this.profile.set(null);

    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Хранилище недоступно.
    }
  }
}