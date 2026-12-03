import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { SnapshotPeriod } from './snapshot-period';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';
import {
  FormControl,
  ReactiveFormsModule,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  Subject,
  Subscription,
  catchError,
  combineLatest,
  finalize,
  forkJoin,
  of,
  startWith,
  switchMap,
} from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import {
  MatPaginatorModule,
  PageEvent,
} from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';

import { Host } from '../../core/api/host.model';
import { HostsService } from '../../core/api/hosts.service';
import {
  AuditRecord,
  SnapshotSummary,
  SnapshotsService,
} from '../../core/api/snapshots.service';
import {
  PolicySummary,
  PoliciesService,
} from '../../core/api/policies.service';
import {
  AnalysisItem,
  AnalysesService,
  HistoryPage,
} from '../../core/api/analyses.service';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-host-detail',
  standalone: true,
  imports: [
    SnapshotPeriod,
    DatePipe,
    RouterLink,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    MatPaginatorModule,
  ],
  templateUrl: './host-detail.html',
  styleUrl: './host-detail.scss',
})
export class HostDetail {
  readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);
  private readonly hostsApi = inject(HostsService);
  private readonly snapshotsApi = inject(SnapshotsService);
  private readonly policiesApi = inject(PoliciesService);
  private readonly analysesApi = inject(AnalysesService);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  private readonly reload = new Subject<void>();
  private historyRequest?: Subscription;

  readonly host = signal<Host | null>(null);
  readonly snapshots = signal<AuditRecord[]>([]);
readonly periodSnapshots = signal<AuditRecord[] | null>(null);

readonly visibleSnapshots = computed(
  () => this.periodSnapshots() ?? this.snapshots(),
);

  readonly policies = signal<PolicySummary[]>([]);

  readonly loading = signal(false);
  readonly error = signal('');
  readonly busy = signal<string | null>(null);
  readonly actionError = signal('');

  readonly file = signal<File | null>(null);
  readonly currentId = signal<number | null>(null);

  readonly policyControl = new FormControl<number | null>(null);

  readonly snapshotSummary =
    signal<SnapshotSummary | null>(null);

  readonly selectedAnalysis =
    signal<AnalysisItem | null>(null);

  readonly history = signal<HistoryPage>({
    items: [],
    total: 0,
    limit: 20,
    offset: 0,
  });

  readonly historyLoading = signal(false);
  readonly historyError = signal('');
  readonly pageSize = signal(20);
  readonly pageIndex = signal(0);

  constructor() {
    effect(() => {
      if (!this.auth.isAdmin() || this.busy() !== null) {
        this.policyControl.disable({ emitEvent: false });
      } else {
        this.policyControl.enable({ emitEvent: false });
      }
    });

    combineLatest([
      this.route.paramMap,
      this.reload.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([params]) => {
        this.historyRequest?.unsubscribe();

        const id = Number(params.get('id'));

        this.loading.set(true);
        this.error.set('');
        this.actionError.set('');
        this.file.set(null);
        this.snapshotSummary.set(null);
        this.selectedAnalysis.set(null);

        if (!Number.isSafeInteger(id) || id <= 0) {
          this.host.set(null);
          this.error.set('Некорректный ID машины.');
          this.loading.set(false);
          return of(null);
        }

        return forkJoin({
          host: this.hostsApi.get(id),
          snapshots: this.snapshotsApi.list(id),
          policies: this.policiesApi.list(),
          history: this.analysesApi.byHost(id),
        }).pipe(
          catchError((error: unknown) => {
            this.host.set(null);
            this.error.set(this.errorMessage(error));
            return of(null);
          }),
          finalize(() => this.loading.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((data) => {
      if (!data) {
        return;
      }

      this.host.set(data.host);
      this.snapshots.set(data.snapshots);
      this.policies.set(data.policies);
      this.policyControl.setValue(data.host.policy_id);

      this.history.set(data.history);
      this.pageSize.set(20);
      this.pageIndex.set(0);
      this.historyError.set('');

      const completed = data.snapshots.filter(
        (snapshot) => snapshot.status === 'COMPLETED',
      );

      this.currentId.set(
        completed.find(
          (snapshot) =>
            snapshot.id !== data.host.baseline_audit_id,
        )?.id
        ?? completed[0]?.id
        ?? null,
      );
    });
  }

  refresh(): void {
    if (!this.loading() && !this.busy()) {
      this.reload.next();
    }
  }

  chooseFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.actionError.set('');

    if (
      file &&
      (file.size === 0 || file.size > 32 * 1024 * 1024)
    ) {
      this.actionError.set(
        'Выберите непустой JSON-файл размером до 32 MiB.',
      );
      input.value = '';
      this.file.set(null);
      return;
    }

    this.file.set(file);
  }

  upload(input: HTMLInputElement): void {
    const host = this.host();
    const file = this.file();

    if (!host || !file || !this.auth.isAdmin()) {
      return;
    }

    this.perform(
      'upload',
      this.snapshotsApi.upload(host.id, file),
      (audit) => {
        this.snapshots.update((items) => [audit, ...items]);
        this.currentId.set(audit.id);
        this.file.set(null);
        input.value = '';

        this.snack.open(
          'Снимок загружен.',
          'Закрыть',
          { duration: 3000 },
        );
      },
    );
  }

  setBaseline(audit: AuditRecord): void {
    const host = this.host();

    if (
      !host ||
      !this.auth.isAdmin() ||
      audit.status !== 'COMPLETED' ||
      host.baseline_audit_id === audit.id
    ) {
      return;
    }

    if (!window.confirm(
      `Назначить снимок №${audit.id} эталоном? ` +
      'Сохранённые анализы останутся прежними.',
    )) {
      return;
    }

    this.perform(
      'baseline',
      this.snapshotsApi.setBaseline(host.id, audit.id),
      () => {
        this.host.update((value) =>
          value
            ? { ...value, baseline_audit_id: audit.id }
            : value,
        );

        this.snack.open(
          'Эталон назначен.',
          'Закрыть',
          { duration: 3000 },
        );
      },
    );
  }

  clearBaseline(): void {
    const host = this.host();

    if (!host || !this.auth.isAdmin()) {
      return;
    }

    if (!window.confirm(
      'Сбросить эталон? Новые сравнения будут ' +
      'недоступны до выбора другого.',
    )) {
      return;
    }

    this.perform(
      'baseline',
      this.snapshotsApi.clearBaseline(host.id),
      () => {
        this.host.update((value) =>
          value
            ? { ...value, baseline_audit_id: null }
            : value,
        );
      },
    );
  }

  savePolicy(): void {
    const host = this.host();

    if (!host || !this.auth.isAdmin()) {
      return;
    }

    this.perform(
      'policy',
      this.hostsApi.assignPolicy(
        host.id,
        this.policyControl.value,
      ),
      (updated) => {
        this.host.set(updated);
        this.policyControl.setValue(updated.policy_id);

        this.snack.open(
          'Назначение политики сохранено.',
          'Закрыть',
          { duration: 3000 },
        );
      },
    );
  }

  analyze(): void {
    const host = this.host();
    const id = this.currentId();

    if (
      !host ||
      host.baseline_audit_id === null ||
      id === null ||
      this.policyControl.value !== host.policy_id ||
      !this.auth.isAdmin()
    ) {
      return;
    }

    this.perform(
      'analysis',
      this.analysesApi.create(id),
      (run) => {
        this.selectedAnalysis.set(run);
        this.loadHistory(0, this.pageSize());

        this.snack.open(
          'Анализ сохранён.',
          'Закрыть',
          { duration: 3000 },
        );
      },
    );
  }

  showSnapshotSummary(id: number): void {
    this.perform(
      'snapshot-summary',
      this.snapshotsApi.summary(id),
      (summary) => this.snapshotSummary.set(summary),
    );
  }

  download(id: number): void {
    this.perform(
      'download',
      this.snapshotsApi.download(id),
      (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = `snapshot-${id}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        window.setTimeout(
          () => URL.revokeObjectURL(url),
          1000,
        );
      },
    );
  }

  pageChanged(event: PageEvent): void {
    this.loadHistory(event.pageIndex, event.pageSize);
  }

  loadHistory(
    index = this.pageIndex(),
    size = this.pageSize(),
  ): void {
    const host = this.host();

    if (!host) {
      return;
    }

    this.historyRequest?.unsubscribe();

    this.pageIndex.set(index);
    this.pageSize.set(size);
    this.historyLoading.set(true);
    this.historyError.set('');

    this.historyRequest = this.analysesApi.byHost(
      host.id,
      size,
      index * size,
    ).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.historyLoading.set(false)),
    ).subscribe({
      next: (page) => {
        if (this.host()?.id === host.id) {
          this.history.set(page);
        }
      },
      error: (error: unknown) => {
        if (this.host()?.id === host.id) {
          this.historyError.set(this.errorMessage(error));
        }
      },
    });
  }

  policyStatus(status: string): string {
    const labels: Record<string, string> = {
      not_assigned: 'Политика не назначена',
      no_rules: 'В политике нет правил',
      evaluated: 'Проверки выполнены',
      not_recorded: 'Статус проверки не записан',
    };

    return labels[status] ?? status;
  }

  private perform<T>(
    label: string,
    request: Observable<T>,
    success: (value: T) => void,
  ): void {
    if (this.busy() || this.loading()) {
      return;
    }

    const hostId = this.host()?.id;

    this.busy.set(label);
    this.actionError.set('');

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(null)),
    ).subscribe({
      next: (value) => {
        if (this.host()?.id === hostId) {
          success(value);
        }
      },
      error: (error: unknown) => {
        if (this.host()?.id === hostId) {
          this.actionError.set(this.errorMessage(error));
        }
      },
    });
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Нет соединения с сервером.';
      }

      if (error.status === 404) {
        return 'Машина, снимок или ресурс API не найден.';
      }

      if (error.status === 413) {
        return 'Размер снимка превышает лимит сервера.';
      }

      if (typeof error.error?.error === 'string') {
        return error.error.error;
      }
    }

    return 'Не удалось выполнить запрос. Попробуйте ещё раз.';
  }
}