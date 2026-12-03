import {
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { PoliciesService } from '../../core/api/policies.service';
import {
  Policy,
  PolicySummary,
} from '../../core/api/policy.model';

@Component({
  selector: 'app-policy-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ policy ? 'Описание политики' : 'Новая политика' }}
    </h2>

    <mat-dialog-content>
      <form
        id="policy-form"
        [formGroup]="form"
        (ngSubmit)="save()"
      >
        <mat-form-field appearance="outline">
          <mat-label>Название</mat-label>
          <input matInput formControlName="name">

          @if (form.controls.name.invalid) {
            <mat-error>Введите название</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Описание</mat-label>
          <textarea
            matInput
            formControlName="description"
            rows="3"
          ></textarea>
        </mat-form-field>

        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button
        mat-button
        mat-dialog-close
        [disabled]="busy()"
      >
        Отмена
      </button>

      <button
        mat-flat-button
        type="submit"
        form="policy-form"
        [disabled]="busy()"
      >
        {{ busy() ? 'Сохранение…' : 'Сохранить' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    form {
      display: grid;
      gap: 12px;
      padding-top: 8px;
    }

    .error {
      color: var(--mat-sys-error);
    }
  `,
})
export class PolicyForm {
  readonly policy = inject<PolicySummary | null>(
    MAT_DIALOG_DATA,
  );

  private readonly ref = inject(
    MatDialogRef<PolicyForm, Policy>,
  );
  private readonly api = inject(PoliciesService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly busy = signal(false);
  readonly error = signal('');

  readonly form = this.fb.nonNullable.group({
    name: [
      this.policy?.name ?? '',
      [Validators.required, Validators.pattern(/\S/)],
    ],
    description: [this.policy?.description ?? ''],
  });

  save(): void {
    if (this.busy()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const input = {
      name: this.form.controls.name.value.trim(),
      description: this.form.controls.description.value.trim(),
    };

    this.busy.set(true);
    this.error.set('');
    this.ref.disableClose = true;

    const request = this.policy
      ? this.api.update(this.policy.id, input)
      : this.api.create(input);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        this.ref.disableClose = false;
      }),
    ).subscribe({
      next: (policy) => this.ref.close(policy),
      error: (error: unknown) => {
        this.error.set(
          error instanceof HttpErrorResponse &&
          error.status === 409
            ? 'Название уже используется.'
            : 'Не удалось сохранить политику. Проверьте поля и соединение.',
        );
      },
    });
  }
}