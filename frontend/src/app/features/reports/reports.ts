import { DatePipe, JsonPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import {
  Subject,
  catchError,
  finalize,
  of,
  startWith,
  switchMap,
} from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

interface ReportRow {
  host_id?: number;
  host_name?: string;
  hostname?: string;

  policy_id?: number | null;
  policy_name?: string | null;

  baseline_audit_id?: number | null;
  baseline_status?: string | null;
  baseline_created_at?: string | null;

  audit_id?: number;
  status?: string;
  snapshot_version?: string;
  snapshot_created_at?: string;

  phase?: string;
  rule_id?: string;
  section?: string;
  definition?: unknown;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [
    DatePipe,
    JsonPipe,
    RouterLink,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './reports.html',
  styleUrl: './reports.scss',
})
export class Reports {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requests = new Subject<string>();

  readonly kinds = [
    { key: 'hosts-with-policies', label: 'Хосты и политики' },
    { key: 'hosts-with-baselines', label: 'Хосты и эталоны' },
    { key: 'audits-with-hosts', label: 'Снимки и хосты' },
    { key: 'policy-rules', label: 'Правила политик' },
  ];

  readonly kind = signal('hosts-with-policies');
  readonly rows = signal<ReportRow[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly search = new FormControl('', { nonNullable: true });

  private readonly query = toSignal(this.search.valueChanges, {
    initialValue: '',
  });

  readonly visible = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();

    return this.rows().filter(
      (row) =>
        !query ||
        JSON.stringify(row).toLocaleLowerCase().includes(query),
    );
  });

  constructor() {
    this.requests
      .pipe(
        startWith(this.kind()),
        switchMap((kind) => {
          this.loading.set(true);
          this.error.set('');
          this.rows.set([]);

          return this.http
            .get<ReportRow[]>(`/api/v1/reports/${kind}`)
            .pipe(
              catchError((error: unknown) => {
                this.error.set(
                  error instanceof HttpErrorResponse && error.status === 0
                    ? 'Нет соединения с сервером.'
                    : 'Не удалось загрузить отчёт.',
                );

                return of([] as ReportRow[]);
              }),
              finalize(() => this.loading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((rows) => this.rows.set(rows));
  }

  select(kind: string): void {
    if (!this.kinds.some((item) => item.key === kind)) return;

    this.kind.set(kind);
    this.search.setValue('');
    this.requests.next(kind);
  }

  refresh(): void {
    this.requests.next(this.kind());
  }
}