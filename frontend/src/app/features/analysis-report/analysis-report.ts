import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  DatePipe,
  JsonPipe,
} from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Subject,
  catchError,
  combineLatest,
  finalize,
  forkJoin,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';

import { AnalysesService } from '../../core/api/analyses.service';
import { SnapshotsService } from '../../core/api/snapshots.service';
import {
  AnalysisRun,
  CoverageInfo,
  PolicyCheck,
  SnapshotChange,
} from '../../core/api/analysis.model';

@Component({
  selector: 'app-analysis-report',
  standalone: true,
  imports: [
    DatePipe,
    JsonPipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    MatTabsModule,
  ],
  templateUrl: './analysis-report.html',
  styleUrl: './analysis-report.scss',
})
export class AnalysisReport {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AnalysesService);
  private readonly snapshotsApi = inject(SnapshotsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();

  readonly report = signal<AnalysisRun | null>(null);
  readonly hostId = signal<number | null>(null);

  readonly coverage =
    signal<Record<string, CoverageInfo>>({});

  readonly loading = signal(false);
  readonly error = signal('');
  readonly tab = signal(0);

  readonly sections = [
    { value: 'files', label: 'Файловая система' },
    { value: 'users', label: 'Пользователи' },
    { value: 'groups', label: 'Группы' },
    { value: 'services', label: 'Службы' },
    { value: 'cron_jobs', label: 'Источники cron' },
    { value: 'listening_ports', label: 'Локальные порты' },
    { value: 'ssh_keys', label: 'SSH-ключи' },
    { value: 'firewall', label: 'Firewall' },
    { value: 'resolver', label: 'DNS' },
    { value: 'system', label: 'Сведения о системе' },
  ];

  readonly kinds = [
    { value: 'added', label: 'Добавлено' },
    {
      value: 'removed',
      label: 'Не найдено при полном сборе',
    },
    { value: 'modified', label: 'Изменено' },
    { value: 'reordered', label: 'Изменён порядок' },
    {
      value: 'newly_observed',
      label: 'Впервые наблюдается',
    },
    {
      value: 'not_observed',
      label: 'Не наблюдается, удаление не подтверждено',
    },
  ];

  readonly coverageRows = computed(() =>
    Object.entries(this.coverage()).map(
      ([section, info]) => ({ section, ...info }),
    ),
  );

  readonly changeSection = signal('');
  readonly changeKind = signal('');
  readonly changeIndex = signal(0);
  readonly changeSize = signal(20);
  readonly changes = signal<SnapshotChange[]>([]);
  readonly changesLoading = signal(false);
  readonly changesError = signal('');
  readonly changesNext = signal(false);

  readonly checkSection = signal('');
  readonly checkStatus = signal('');
  readonly checkPhase = signal('');
  readonly checkIndex = signal(0);
  readonly checkSize = signal(20);
  readonly checks = signal<PolicyCheck[]>([]);
  readonly checksLoading = signal(false);
  readonly checksError = signal('');
  readonly checksNext = signal(false);

  constructor() {
    combineLatest([
      this.route.paramMap,
      this.reload.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([params]) => {
        this.report.set(null);
        this.hostId.set(null);
        this.coverage.set({});
        this.error.set('');
        this.loading.set(true);
        this.changeIndex.set(0);
        this.checkIndex.set(0);

        const id = Number(params.get('id'));

        if (!Number.isSafeInteger(id) || id <= 0) {
          this.error.set('Некорректный ID анализа.');
          this.loading.set(false);
          return of(null);
        }

        return forkJoin({
          run: this.api.get(id),
          coverage: this.api.coverage(id),
        }).pipe(
          switchMap((data) =>
            this.snapshotsApi.get(
              data.run.current_audit_id,
            ).pipe(
              map((audit) => ({
                ...data,
                hostId: audit.host_id,
              })),
            ),
          ),
          catchError((error: unknown) => {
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

      this.hostId.set(data.hostId);
      this.coverage.set(data.coverage);
      this.report.set(data.run);
    });

    effect((onCleanup) => {
      const id = this.report()?.id;

      if (!id) {
        this.changes.set([]);
        this.changesNext.set(false);
        this.changesLoading.set(false);
        return;
      }

      const size = this.changeSize();
      const offset = this.changeIndex() * size;

      const filters = {
        section: this.changeSection(),
        kind: this.changeKind(),
      };

      this.changesLoading.set(true);
      this.changesError.set('');

      const request = this.api.changes(
        id,
        filters,
        size + 1,
        offset,
      ).subscribe({
        next: (page) => {
          this.changes.set(page.items.slice(0, size));
          this.changesNext.set(page.items.length > size);
          this.changesLoading.set(false);
        },
        error: (error: unknown) => {
          this.changes.set([]);
          this.changesNext.set(false);
          this.changesError.set(this.errorMessage(error));
          this.changesLoading.set(false);
        },
      });

      onCleanup(() => request.unsubscribe());
    });

    effect((onCleanup) => {
      const id = this.report()?.id;

      if (!id) {
        this.checks.set([]);
        this.checksNext.set(false);
        this.checksLoading.set(false);
        return;
      }

      const size = this.checkSize();
      const offset = this.checkIndex() * size;

      const filters = {
        section: this.checkSection(),
        status: this.checkStatus(),
        phase: this.checkPhase(),
      };

      this.checksLoading.set(true);
      this.checksError.set('');

      const request = this.api.checks(
        id,
        filters,
        size + 1,
        offset,
      ).subscribe({
        next: (page) => {
          this.checks.set(page.items.slice(0, size));
          this.checksNext.set(page.items.length > size);
          this.checksLoading.set(false);
        },
        error: (error: unknown) => {
          this.checks.set([]);
          this.checksNext.set(false);
          this.checksError.set(this.errorMessage(error));
          this.checksLoading.set(false);
        },
      });

      onCleanup(() => request.unsubscribe());
    });
  }

  refresh(): void {
    if (!this.loading()) {
      this.reload.next();
    }
  }

  changeFilter(section: string, kind: string): void {
    this.changeSection.set(section);
    this.changeKind.set(kind);
    this.changeIndex.set(0);
  }

  checkFilter(
    section: string,
    status: string,
    phase: string,
  ): void {
    this.checkSection.set(section);
    this.checkStatus.set(status);
    this.checkPhase.set(phase);
    this.checkIndex.set(0);
  }

  changePageSize(size: number): void {
    this.changeSize.set(size);
    this.changeIndex.set(0);
  }

  checkPageSize(size: number): void {
    this.checkSize.set(size);
    this.checkIndex.set(0);
  }

  showFailed(): void {
    this.checkFilter('', 'fail', '');
    this.tab.set(1);
  }

  sectionLabel(value: string): string {
    return this.sections.find(
      (section) => section.value === value,
    )?.label ?? value;
  }

  kindLabel(value: string): string {
    return this.kinds.find(
      (kind) => kind.value === value,
    )?.label ?? value;
  }

  statusLabel(value: string): string {
    const labels: Record<string, string> = {
      pass: 'Выполнено',
      fail: 'Нарушение',
      unknown: 'Недостаточно данных',
      ok: 'Сбор без зарегистрированных ошибок',
      partial: 'Неполные данные',
    };

    return labels[value] ?? value;
  }

  policyLabel(value: string): string {
    const labels: Record<string, string> = {
      not_assigned:
        'Политика не назначена. Выполнено только сравнение.',
      no_rules:
        'В сохранённой политике нет правил для проверки.',
      evaluated:
        'Проверка политики выполнена. Результаты приведены ниже.',
      not_recorded:
        'Для старого анализа отдельный статус проверки политики не записывался.',
    };

    return labels[value] ?? value;
  }

  reasonLabel(value?: string): string {
    if (!value) {
      return '';
    }

    const labels: Record<string, string> = {
      'field does not satisfy the policy':
        'Значение поля не соответствует правилу.',
      'forbidden change detected':
        'Обнаружено запрещённое изменение.',
      'required object is missing':
        'Обязательный объект не найден.',
      'forbidden object is present':
        'Найден запрещённый объект.',
      'comparison coverage is incomplete':
        'Сравнение выполнено по неполным данным.',
      'incomplete collection, coverage, or field value':
        'Для проверки недостаточно данных о сборе или значении поля.',
      'absence in the current snapshot cannot be confirmed':
        'Отсутствие объекта в текущем снимке не подтверждено.',
      'absence in the baseline cannot be confirmed':
        'Отсутствие объекта в эталоне не подтверждено.',
    };

    return labels[value] ?? value;
  }

  objectLabel(key?: string): string {
    if (!key) {
      return 'Все подходящие объекты';
    }

    try {
      const parts: unknown = JSON.parse(key);

      if (Array.isArray(parts)) {
        return parts.map(String).join(' · ');
      }
    } catch {
      // Обычный путь или имя объекта.
    }

    return key;
  }

  changeTitle(change: SnapshotChange): string {
    if (
      change.section === 'firewall' &&
      change.kind !== 'reordered'
    ) {
      const value =
        change.after_object ??
        change.before_object ??
        change.after ??
        change.before;

      if (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value)
      ) {
        const object = value as Record<string, unknown>;

        return [
          object['kind'],
          object['family'],
          object['table'],
          object['name'] ?? object['chain'],
        ].filter(
          (part) =>
            part !== undefined &&
            part !== null &&
            part !== '',
        ).join(' / ') || this.objectLabel(change.object_key);
      }
    }

    return this.objectLabel(change.object_key);
  }

  valueLabel(value: unknown, field?: string): string {
    if (value === undefined) {
      return 'Не записано';
    }

    if (value === null) {
      return 'Нет значения';
    }

    if (
      field === 'mode' &&
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 0
    ) {
      return value.toString(8).padStart(4, '0') +
        ' (' + value + ')';
    }

    if (typeof value === 'boolean') {
      return value ? 'Да' : 'Нет';
    }

    if (typeof value === 'string') {
      return value || '(пустая строка)';
    }

    return JSON.stringify(value, null, 2) ?? String(value);
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Нет соединения с сервером.';
      }

      if (error.status === 404) {
        return 'Анализ, снимок или ресурс API не найден.';
      }

      if (typeof error.error?.error === 'string') {
        return error.error.error;
      }
    }

    return 'Не удалось загрузить данные. Попробуйте ещё раз.';
  }
}