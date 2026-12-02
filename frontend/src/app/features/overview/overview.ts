import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';

import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [
    MatButtonModule,
    MatCardModule,
  ],
  template: `
    <h1>Обзор</h1>

    <mat-card>
      <mat-card-content>
        <h2>Учётная запись</h2>

        <p>
          Пользователь:
          <strong>{{ auth.user()?.username }}</strong>
        </p>

        <p>
          Роль:
          {{ auth.isAdmin() ? 'Администратор' : 'Пользователь' }}
        </p>

        <button
          mat-stroked-button
          [disabled]="busy()"
          (click)="refresh()"
        >
          {{ busy() ? 'Обновление…' : 'Обновить профиль' }}
        </button>

        @if (message()) {
          <p role="status">{{ message() }}</p>
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      max-width: 720px;
      margin: auto;
    }

    mat-card-content {
      padding: 24px !important;
    }
  `,
})
export class Overview {
  readonly auth = inject(AuthService);

  private readonly destroyRef = inject(DestroyRef);

  readonly busy = signal(false);
  readonly message = signal('');

  refresh(): void {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.message.set('');

    this.auth.refreshUser().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.message.set('Профиль обновлён.');
      },
      error: () => {
        this.message.set(
          'Не удалось обновить профиль. Попробуйте ещё раз.',
        );
      },
    });
  }
}