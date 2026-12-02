import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  FormControl,
  ReactiveFormsModule,
} from '@angular/forms';
import {
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';

import { Host } from '../../core/api/host.model';
import { HostsService } from '../../core/api/hosts.service';
import { AuthService } from '../../core/auth/auth.service';
import { HostForm } from './host-form';
import { RouterLink } from '@angular/router';

type SortField = 'name' | 'hostname' | 'os' | 'created_at';

@Component({
  selector: 'app-hosts',
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSortModule,
    MatTableModule,
  ],
  templateUrl: './hosts.html',
  styleUrl: './hosts.scss',
})
export class Hosts {
  readonly auth = inject(AuthService);

  private readonly api = inject(HostsService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly hosts = signal<Host[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly deletingId = signal<number | null>(null);

  readonly view = signal<'table' | 'cards'>('table');

  readonly sort = signal<Sort>({
    active: 'name',
    direction: 'asc',
  });

  readonly orderKey = computed(
    () => `${this.sort().active}.${this.sort().direction}`,
  );

  readonly search = new FormControl('', {
    nonNullable: true,
  });

  private readonly query = toSignal(
    this.search.valueChanges,
    { initialValue: '' },
  );

  readonly columns = computed(() => [
    'name',
    'hostname',
    'os',
    'baseline',
    'policy',
    ...(this.auth.isAdmin() ? ['actions'] : []),
  ]);

  readonly visibleHosts = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('ru');
    const order = this.sort();
    const field = order.active as SortField;
    const direction = order.direction === 'desc' ? -1 : 1;

    return this.hosts()
      .filter((host) =>
        [
          host.name,
          host.hostname,
          host.os,
          host.description,
        ].some((value) =>
          (value ?? '').toLocaleLowerCase('ru').includes(query),
        ),
      )
      .sort((a, b) => {
        const comparison = field === 'created_at'
          ? Date.parse(a.created_at) - Date.parse(b.created_at)
          : (a[field] ?? '').localeCompare(
              b[field] ?? '',
              'ru',
              {
                numeric: true,
                sensitivity: 'base',
              },
            );

        return comparison * direction || a.id - b.id;
      });
  });

  constructor() {
    this.load();
  }

  load(): void {
    if (this.loading() || this.deletingId() !== null) {
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.api.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (hosts) => {
        this.hosts.set(hosts ?? []);
      },
      error: () => {
        this.error.set(
          'Не удалось загрузить машины. Проверьте соединение и повторите запрос.',
        );
      },
    });
  }

  changeSort(sort: Sort): void {
    if (
      !['name', 'hostname', 'os', 'created_at']
        .includes(sort.active)
    ) {
      return;
    }

    this.sort.set({
      active: sort.active,
      direction: sort.direction || 'asc',
    });
  }

  changeOrder(value: string): void {
    const [active, direction] = value.split('.');

    this.changeSort({
      active,
      direction: direction === 'desc' ? 'desc' : 'asc',
    });
  }

  openForm(host?: Host): void {
    if (
      !this.auth.isAdmin() ||
      this.loading() ||
      this.deletingId() !== null
    ) {
      return;
    }

    const ref = this.dialog.open<HostForm, Host | null, Host>(
      HostForm,
      {
        data: host ?? null,
        width: '640px',
        maxWidth: '95vw',
        autoFocus: 'first-tabbable',
      },
    );

    ref.afterClosed().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((saved) => {
      if (!saved) {
        return;
      }

      this.hosts.update((items) => {
        const exists = items.some(
          (item) => item.id === saved.id,
        );

        return exists
          ? items.map((item) =>
              item.id === saved.id ? saved : item,
            )
          : [...items, saved];
      });

      this.snackBar.open(
        'Машина сохранена.',
        'Закрыть',
        { duration: 3000 },
      );
    });
  }

  remove(host: Host): void {
    if (
      !this.auth.isAdmin() ||
      this.loading() ||
      this.deletingId() !== null
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Удалить машину «${host.name}»? ` +
      'Связанные снимки также будут удалены, ' +
      'если операция разрешена сервером. ' +
      'Отменить удаление нельзя.',
    );

    if (!confirmed) {
      return;
    }

    this.deletingId.set(host.id);

    this.api.remove(host.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.deletingId.set(null)),
    ).subscribe({
      next: () => {
        this.hosts.update((items) =>
          items.filter((item) => item.id !== host.id),
        );

        this.snackBar.open(
          'Машина удалена.',
          'Закрыть',
          { duration: 3000 },
        );
      },
      error: () => {
        this.snackBar.open(
          'Не удалось удалить машину. Проверьте соединение и ограничения связанных данных.',
          'Закрыть',
          { duration: 7000 },
        );
      },
    });
  }
}