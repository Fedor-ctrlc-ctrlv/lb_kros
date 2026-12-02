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

import { Host, HostInput } from '../../core/api/host.model';
import { HostsService } from '../../core/api/hosts.service';

@Component({
  selector: 'app-host-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './host-form.html',
  styles: `
    form {
      display: grid;
      gap: 8px;
      padding-top: 8px;
    }

    .row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    mat-form-field {
      width: 100%;
    }

    .error {
      color: var(--mat-sys-error);
    }

    @media (max-width: 500px) {
      .row {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class HostForm {
  readonly host = inject<Host | null>(MAT_DIALOG_DATA);

  private readonly ref = inject(MatDialogRef<HostForm, Host>);
  private readonly api = inject(HostsService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly busy = signal(false);
  readonly error = signal('');

  readonly form = this.fb.nonNullable.group({
    name: [
      this.host?.name ?? '',
      [Validators.required, Validators.pattern(/\S/)],
    ],
    hostname: [
      this.host?.hostname ?? '',
      [Validators.required, Validators.pattern(/\S/)],
    ],
    description: [this.host?.description ?? ''],
    os: [this.host?.os ?? ''],
    kernel: [this.host?.kernel ?? ''],
    architecture: [this.host?.architecture ?? ''],
  });

  save(): void {
    if (this.busy()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    const input: HostInput = {
      name: value.name.trim(),
      hostname: value.hostname.trim(),
      description: value.description.trim(),
      os: value.os.trim(),
      kernel: value.kernel.trim(),
      architecture: value.architecture.trim(),
    };

    this.busy.set(true);
    this.error.set('');
    this.ref.disableClose = true;

    const request = this.host
      ? this.api.update(this.host.id, input)
      : this.api.create(input);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.busy.set(false);
        this.ref.disableClose = false;
      }),
    ).subscribe({
      next: (host) => {
        this.ref.close(host);
      },
      error: (error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 409
        ) {
          this.error.set(
            'Машина с таким названием уже существует. Выберите другое.',
          );
        } else if (
          error instanceof HttpErrorResponse &&
          error.status === 400
        ) {
          this.error.set(
            'Проверьте значения полей. Название и hostname обязательны.',
          );
        } else if (
          error instanceof HttpErrorResponse &&
          error.status === 404
        ) {
          this.error.set(
            'Машина больше не существует. Закройте форму и обновите список.',
          );
        } else if (
          error instanceof HttpErrorResponse &&
          error.status === 403
        ) {
          this.error.set('Нет прав на изменение машины.');
        } else {
          this.error.set(
            'Не удалось сохранить машину. Попробуйте ещё раз.',
          );
        }
      },
    });
  }
}