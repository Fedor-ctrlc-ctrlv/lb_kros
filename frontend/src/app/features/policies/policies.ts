import {
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { JsonPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthService } from '../../core/auth/auth.service';
import { PoliciesService } from '../../core/api/policies.service';
import {
  EnginePolicy,
  EngineRule,
  Policy,
  PolicySummary,
  RulePhase,
  policyDraft,
} from '../../core/api/policy.model';

import { PolicyForm } from './policy-form';
import { RuleForm } from './rule-form';

@Component({
  selector: 'app-policies',
  standalone: true,
  imports: [
    JsonPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './policies.html',
  styleUrl: './policies.scss',
})
export class Policies {
  readonly auth = inject(AuthService);

  private readonly api = inject(PoliciesService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly policies = signal<PolicySummary[]>([]);
  readonly selected = signal<Policy | null>(null);
  readonly draft = signal<EnginePolicy | null>(null);

  readonly dirty = signal(false);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly search = new FormControl('', {
    nonNullable: true,
  });

  private readonly query = toSignal(
    this.search.valueChanges,
    { initialValue: '' },
  );

  readonly visible = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('ru');

    return this.policies().filter((policy) =>
      (policy.name + ' ' + policy.description)
        .toLocaleLowerCase('ru')
        .includes(query),
    );
  });

  readonly groups = [
    {
      phase: 'state_rules' as RulePhase,
      label: 'Проверки текущего состояния',
    },
    {
      phase: 'change_rules' as RulePhase,
      label: 'Запреты изменений относительно эталона',
    },
  ];

  constructor() {
    this.loadList();
  }

  loadList(): void {
    if (this.loading()) return;

    this.loading.set(true);
    this.error.set('');

    this.api.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (items) => this.policies.set(items),
      error: (error: unknown) => {
        this.error.set(this.errorMessage(error));
      },
    });
  }

  open(policy: PolicySummary): void {
    if (this.busy() || !this.discardConfirmed()) return;

    this.busy.set(true);
    this.error.set('');

    this.api.get(policy.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (value) => this.select(value),
      error: (error: unknown) => {
        this.error.set(this.errorMessage(error));
      },
    });
  }

  metadata(create = false): void {
    if (!this.auth.isAdmin() || this.busy()) return;

    const selected = this.selected();

    if (!create && !selected) return;
    if (create && !this.discardConfirmed()) return;

    const ref = this.dialog.open<
      PolicyForm,
      PolicySummary | null,
      Policy
    >(PolicyForm, {
      data: create ? null : selected,
      width: '560px',
      maxWidth: '95vw',
    });

    ref.afterClosed().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((saved) => {
      if (!saved) return;

      if (create) {
        this.select(saved);
      } else {
        this.selected.set(saved);
      }

      this.loadList();
    });
  }

  editRule(phase: RulePhase, index?: number): void {
    if (
      !this.auth.isAdmin() ||
      this.busy() ||
      !this.draft()
    ) return;

    const definition = this.draft()!;

    const original = index === undefined
      ? undefined
      : definition[phase]?.[index];

    if (index !== undefined && !original) return;

    const otherIds = this.groups.flatMap((group) =>
      (definition[group.phase] ?? [])
        .filter((_, i) =>
          !(group.phase === phase && i === index),
        )
        .map((rule) => rule.id),
    );

    const ref = this.dialog.open<
      RuleForm,
      unknown,
      EngineRule
    >(RuleForm, {
      data: {
        phase,
        rule: original ? structuredClone(original) : undefined,
        otherIds,
      },
      width: '680px',
      maxWidth: '95vw',
    });

    ref.afterClosed().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((rule) => {
      if (!rule) return;

      this.draft.update((value) => {
        if (!value) return value;

        const rules = [...(value[phase] ?? [])];

        if (index === undefined) {
          rules.push(rule);
        } else {
          rules[index] = rule;
        }

        return { ...value, [phase]: rules };
      });

      this.dirty.set(true);
    });
  }

  removeRule(phase: RulePhase, index: number): void {
    if (!this.auth.isAdmin() || this.busy()) return;

    const rule = this.draft()?.[phase]?.[index];

    if (!rule || !window.confirm(
      `Удалить правило «${rule.id}» из черновика?`,
    )) return;

    this.draft.update((value) =>
      value
        ? {
            ...value,
            [phase]: (value[phase] ?? [])
              .filter((_, i) => i !== index),
          }
        : value,
    );

    this.dirty.set(true);
  }

  save(): void {
    const selected = this.selected();
    const definition = this.draft();

    if (
      !selected ||
      !definition ||
      !this.auth.isAdmin() ||
      this.busy()
    ) return;

    this.busy.set(true);
    this.error.set('');

    this.api.saveDefinition(
      selected.id,
      definition,
    ).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (saved) => {
        this.draft.set(policyDraft(saved));
        this.dirty.set(false);

        this.selected.set({
          ...selected,
          engine_policy: saved,
          configured: true,
          state_rule_count: saved.state_rules?.length ?? 0,
          change_rule_count: saved.change_rules?.length ?? 0,
        });

        this.loadList();

        this.snack.open(
          'Определение политики сохранено.',
          'Закрыть',
          { duration: 3000 },
        );
      },
      error: (error: unknown) => {
        this.error.set(this.errorMessage(error));
      },
    });
  }

  reset(): void {
    const selected = this.selected();
    if (selected) this.open(selected);
  }

  removePolicy(): void {
    const selected = this.selected();

    if (
      !selected ||
      !this.auth.isAdmin() ||
      this.busy()
    ) return;

    if (!window.confirm(
      `Удалить политику «${selected.name}»? ` +
      'Назначения на машинах будут сброшены. ' +
      'Сохранённые результаты анализов останутся. ' +
      'Несохранённый черновик будет потерян.',
    )) return;

    this.busy.set(true);
    this.error.set('');

    this.api.remove(selected.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.selected.set(null);
        this.draft.set(null);
        this.dirty.set(false);
        this.loadList();
      },
      error: (error: unknown) => {
        this.error.set(this.errorMessage(error));
      },
    });
  }

  canLeave(): boolean {
    // Выход или истечение сеанса не блокируем черновиком.
    if (!this.auth.user()) return true;
    if (this.busy()) return false;

    return this.discardConfirmed();
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty() || this.busy()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  private discardConfirmed(): boolean {
    return !this.dirty() || window.confirm(
      'Есть несохранённые правила. Продолжить без сохранения?',
    );
  }

  private select(policy: Policy): void {
    this.selected.set(policy);
    this.draft.set(policyDraft(policy.engine_policy));
    this.dirty.set(false);
    this.error.set('');
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Нет соединения с сервером.';
      }

      if (error.status === 413) {
        return 'Определение политики превышает лимит сервера.';
      }

      if (typeof error.error?.error === 'string') {
        return error.error.error;
      }
    }

    return 'Не удалось выполнить операцию.';
  }
}