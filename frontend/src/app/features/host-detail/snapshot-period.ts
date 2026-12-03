import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import {
  AuditRecord,
  SnapshotsService,
} from '../../core/api/snapshots.service';

@Component({
  selector: 'app-snapshot-period',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="apply()">
      <mat-form-field appearance="outline">
        <mat-label>Импорт: начиная с</mat-label>

        <input
          matInput
          type="datetime-local"
          formControlName="from"
        >
      </mat-form-field>

      <mat-form-field appearance="outline">
        <mat-label>Импорт: до, не включая</mat-label>

        <input
          matInput
          type="datetime-local"
          formControlName="to"
        >
      </mat-form-field>

      <button
        mat-stroked-button
        type="submit"
        [disabled]="loading() || disabled()"
      >
        Применить
      </button>

      <button
        mat-button
        type="button"
        (click)="reset()"
        [disabled]="disabled()"
      >
        Сбросить
      </button>
    </form>

    <p>
      Даты вводятся в местном времени браузера.
      Фильтр работает по времени импорта на сервер.
    </p>

    @if (loading()) {
      <p role="status">Загрузка снимков за период…</p>
    }

    @if (active()) {
      <p role="status">
        Период применён.
        Для обновления результата нажмите «Применить».
      </p>
    }

    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    }
  `,
  styles: `
    form {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }

    .error {
      color: #b3261e;
    }
  `,
})
export class SnapshotPeriod {
  readonly hostId = input.required<number>();
  readonly disabled = input(false);

  readonly records = output<AuditRecord[] | null>();

  private readonly api = inject(SnapshotsService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;

  readonly loading = signal(false);
  readonly active = signal(false);
  readonly error = signal('');

  readonly form = new FormGroup({
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      this.hostId();
      this.reset();
    });
  }

  apply(): void {
    if (this.disabled() || this.loading()) return;

    const { from, to } = this.form.getRawValue();

    const start = new Date(from);
    const end = new Date(to);

    if (
      !from ||
      !to ||
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      start >= end
    ) {
      this.error.set(
        'Заполните обе даты: начало должно быть раньше окончания.',
      );
      return;
    }

    this.request?.unsubscribe();

    this.error.set('');
    this.loading.set(true);

    this.request = this.api
      .list(
        this.hostId(),
        start.toISOString(),
        end.toISOString(),
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (rows) => {
          this.records.emit(rows);
          this.active.set(true);
        },

        error: (error: unknown) => {
          this.error.set(
            error instanceof HttpErrorResponse && error.status === 0
              ? 'Нет соединения с сервером.'
              : 'Не удалось получить снимки за период.',
          );
        },
      });
  }

  reset(): void {
    this.request?.unsubscribe();

    this.form.reset({ from: '', to: '' });

    this.error.set('');
    this.active.set(false);

    this.records.emit(null);
  }
}