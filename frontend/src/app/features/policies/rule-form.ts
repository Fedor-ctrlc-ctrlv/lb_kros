import {
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs';

import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import {
  EngineRule,
  RulePhase,
} from '../../core/api/policy.model';

interface RuleDialogData {
  phase: RulePhase;
  rule?: EngineRule;
  otherIds: string[];
}

interface Field {
  key:
    | 'path'
    | 'family'
    | 'table'
    | 'chain'
    | 'expected'
    | 'addresses'
    | 'service'
    | 'username'
    | 'protocol'
    | 'port'
    | 'address';
  label: string;
  hint?: string;
  optional?: boolean;
  options?: string[];
}

const PATH: Field = {
  key: 'path',
  label: 'Путь',
  hint: 'Например, /var/tmp/audit-demo',
};

const FIELDS: Record<string, Field[]> = {
  firewall: [
    {
      key: 'family',
      label: 'Семейство',
      options: ['ip', 'ip6', 'inet', 'arp', 'bridge', 'netdev'],
    },
    { key: 'table', label: 'Таблица' },
    { key: 'chain', label: 'Цепочка' },
    {
      key: 'expected',
      label: 'Политика цепочки',
      options: ['drop', 'accept'],
    },
  ],
  dns: [
    {
      key: 'addresses',
      label: 'Разрешённые DNS-серверы',
      hint: 'Через запятую или пробел',
    },
  ],
  service: [
    {
      key: 'service',
      label: 'Имя службы',
      hint: 'Например, ssh.service',
    },
    {
      key: 'expected',
      label: 'Ожидаемое состояние',
      hint: 'Например, active, inactive или failed',
    },
  ],
  file_bits: [PATH],
  file_mode: [PATH],
  ssh: [
    {
      key: 'username',
      label: 'Пользователь',
      optional: true,
      hint: 'Пусто — все пользователи',
    },
  ],
  dns_change: [],
  port: [
    {
      key: 'protocol',
      label: 'Протокол',
      options: ['tcp', 'udp'],
    },
    {
      key: 'port',
      label: 'Порт',
      hint: 'Целое число от 1 до 65535',
    },
    {
      key: 'address',
      label: 'Адрес привязки',
      optional: true,
      hint: 'Пусто — любой адрес',
    },
  ],
};

const TEMPLATES = [
  {
    value: 'firewall',
    label: 'Политика цепочки firewall',
    phase: 'state_rules',
  },
  {
    value: 'dns',
    label: 'Только разрешённые DNS-серверы',
    phase: 'state_rules',
  },
  {
    value: 'service',
    label: 'Состояние службы',
    phase: 'state_rules',
  },
  {
    value: 'file_bits',
    label: 'Запрет записи для остальных',
    phase: 'state_rules',
  },
  {
    value: 'port',
    label: 'Запрет локального порта',
    phase: 'state_rules',
  },
  {
    value: 'file_mode',
    label: 'Запрет изменения прав объекта',
    phase: 'change_rules',
  },
  {
    value: 'ssh',
    label: 'Запрет добавления SSH-ключей',
    phase: 'change_rules',
  },
  {
    value: 'dns_change',
    label: 'Запрет изменения DNS-серверов',
    phase: 'change_rules',
  },
];

function cleanText(value: unknown): value is string {
  return typeof value === 'string' &&
    value.length > 0 &&
    value === value.trim();
}

function templateFor(
  rule: EngineRule,
  phase: RulePhase,
): string {
  if (!cleanText(rule.id)) return 'advanced';

  const allowed = phase === 'state_rules'
    ? ['id', 'section', 'match', 'field', 'operator', 'value']
    : ['id', 'section', 'match', 'field', 'kind'];

  if (Object.keys(rule).some((key) => !allowed.includes(key))) {
    return 'advanced';
  }

  const match = rule.match ?? {};
  const keys = Object.keys(match);
  const only = (...names: string[]) =>
    keys.every((key) => names.includes(key));

  if (phase === 'state_rules') {
    if (
      rule.section === 'firewall' &&
      rule.operator === 'equals' &&
      rule.field === 'policy' &&
      ['drop', 'accept'].includes(String(rule.value)) &&
      match['kind'] === 'chain' &&
      typeof match['family'] === 'string' &&
      cleanText(match['table']) &&
      cleanText(match['name']) &&
      only('kind', 'family', 'table', 'name') &&
      FIELDS['firewall'][0].options!.includes(
        String(match['family']),
      )
    ) return 'firewall';

    if (
      rule.section === 'resolver' &&
      rule.operator === 'subset_of' &&
      rule.field === 'nameservers' &&
      keys.length === 0 &&
      Array.isArray(rule.value) &&
      rule.value.length > 0 &&
      rule.value.every(
        (value) => typeof value === 'string' &&
          value.length > 0 &&
          !/[\s,]/.test(value),
      )
    ) return 'dns';

    if (
      rule.section === 'services' &&
      rule.operator === 'equals' &&
      rule.field === 'active_state' &&
      cleanText(rule.value) &&
      cleanText(match['name']) &&
      only('name')
    ) return 'service';

    if (
      rule.section === 'files' &&
      rule.operator === 'no_bits' &&
      rule.field === 'mode' &&
      rule.value === 2 &&
      cleanText(match['path']) &&
      match['path'].startsWith('/') &&
      only('path')
    ) return 'file_bits';

    if (
      rule.section === 'listening_ports' &&
      rule.operator === 'absent' &&
      !rule.field &&
      rule.value === undefined &&
      ['tcp', 'udp'].includes(String(match['protocol'])) &&
      Number.isInteger(match['port']) &&
      Number(match['port']) >= 1 &&
      Number(match['port']) <= 65535 &&
      (
        match['address'] === undefined ||
        cleanText(match['address'])
      ) &&
      only('protocol', 'port', 'address')
    ) return 'port';
  } else {
    if (
      rule.section === 'files' &&
      rule.kind === 'modified' &&
      rule.field === 'mode' &&
      cleanText(match['path']) &&
      match['path'].startsWith('/') &&
      only('path')
    ) return 'file_mode';

    if (
      rule.section === 'ssh_keys' &&
      rule.kind === 'added' &&
      !rule.field &&
      (
        match['username'] === undefined ||
        cleanText(match['username'])
      ) &&
      only('username')
    ) return 'ssh';

    if (
      rule.section === 'resolver' &&
      rule.kind === 'modified' &&
      rule.field === 'nameservers' &&
      keys.length === 0
    ) return 'dns_change';
  }

  return 'advanced';
}

@Component({
  selector: 'app-rule-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './rule-form.html',
  styles: `
    form {
      display: grid;
      gap: 12px;
      padding-top: 8px;
    }

    .error {
      color: var(--mat-sys-error);
    }

    textarea {
      font-family: monospace;
    }
  `,
})
export class RuleForm {
  readonly data = inject<RuleDialogData>(MAT_DIALOG_DATA);

  private readonly ref = inject(
    MatDialogRef<RuleForm, EngineRule>,
  );
  private readonly fb = inject(FormBuilder);

  readonly error = signal('');

  readonly templates = TEMPLATES.filter(
    (template) => template.phase === this.data.phase,
  );

  readonly template = new FormControl(
    this.data.rule
      ? templateFor(this.data.rule, this.data.phase)
      : this.templates[0].value,
    { nonNullable: true },
  );

  private readonly templateValue = toSignal(
    this.template.valueChanges,
    { initialValue: this.template.value },
  );

  readonly fields = computed(
    () => FIELDS[this.templateValue()] ?? [],
  );

  readonly form = this.fb.nonNullable.group({
    id: ['rule-' + Date.now().toString(36)],
    path: [''],
    family: ['ip'],
    table: ['filter'],
    chain: ['FORWARD'],
    expected: ['drop'],
    addresses: ['127.0.0.53'],
    service: [''],
    username: [''],
    protocol: ['tcp'],
    port: ['23'],
    address: [''],
    raw: [''],
  });

  constructor() {
    const rule = this.data.rule;

    if (rule) {
      const match = rule.match ?? {};

      this.form.patchValue({
        id: rule.id,
        raw: JSON.stringify(rule, null, 2),
        path: String(match['path'] ?? ''),
        family: String(match['family'] ?? 'ip'),
        table: String(match['table'] ?? 'filter'),
        chain: String(match['name'] ?? 'FORWARD'),
        expected: typeof rule.value === 'string'
          ? rule.value
          : 'drop',
        addresses: Array.isArray(rule.value)
          ? rule.value.join(', ')
          : '127.0.0.53',
        service: String(match['name'] ?? ''),
        username: String(match['username'] ?? ''),
        protocol: String(match['protocol'] ?? 'tcp'),
        port: String(match['port'] ?? 23),
        address: String(match['address'] ?? ''),
      });
    }

    let previous = this.template.value;

    this.template.valueChanges.pipe(
      startWith(this.template.value),
      takeUntilDestroyed(),
    ).subscribe((key) => {
      this.error.set('');

      if (key !== previous && key === 'service') {
        this.form.controls.expected.setValue('active');
      }
      if (key !== previous && key === 'firewall') {
        this.form.controls.expected.setValue('drop');
      }
      previous = key;

      for (const control of Object.values(this.form.controls)) {
        control.clearValidators();
        control.updateValueAndValidity({ emitEvent: false });
      }

      const required = [
        Validators.required,
        Validators.pattern(/\S/),
      ];

      if (key === 'advanced') {
        this.form.controls.raw.setValidators(required);

        if (!this.form.controls.raw.value) {
          const example = this.data.phase === 'state_rules'
            ? {
                id: this.form.controls.id.value,
                section: 'users',
                operator: 'exists',
                match: { username: 'root' },
              }
            : {
                id: this.form.controls.id.value,
                section: 'users',
                kind: 'added',
              };

          this.form.controls.raw.setValue(
            JSON.stringify(example, null, 2),
          );
        }
      } else {
        this.form.controls.id.setValidators(required);

        for (const field of FIELDS[key] ?? []) {
          if (!field.optional) {
            this.form.controls[field.key].setValidators(required);
          }
        }

        if (key === 'port') {
          this.form.controls.port.setValidators([
            Validators.required,
            Validators.pattern(/^\d+$/),
            Validators.min(1),
            Validators.max(65535),
          ]);
        }
      }

      for (const control of Object.values(this.form.controls)) {
        control.updateValueAndValidity({ emitEvent: false });
      }
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const id = value.id.trim();
    let rule: EngineRule;

    try {
      switch (this.template.value) {
        case 'firewall':
          rule = {
            id,
            section: 'firewall',
            match: {
              kind: 'chain',
              family: value.family,
              table: value.table.trim(),
              name: value.chain.trim(),
            },
            field: 'policy',
            operator: 'equals',
            value: value.expected,
          };
          break;

        case 'dns':
          rule = {
            id,
            section: 'resolver',
            field: 'nameservers',
            operator: 'subset_of',
            value: value.addresses.split(/[\s,]+/).filter(Boolean),
          };
          break;

        case 'service':
          rule = {
            id,
            section: 'services',
            match: { name: value.service.trim() },
            field: 'active_state',
            operator: 'equals',
            value: value.expected.trim(),
          };
          break;

        case 'file_bits':
          rule = {
            id,
            section: 'files',
            match: { path: value.path.trim() },
            field: 'mode',
            operator: 'no_bits',
            value: 2,
          };
          break;

        case 'file_mode':
          rule = {
            id,
            section: 'files',
            match: { path: value.path.trim() },
            field: 'mode',
            kind: 'modified',
          };
          break;

        case 'ssh':
          rule = {
            id,
            section: 'ssh_keys',
            kind: 'added',
            ...(value.username.trim()
              ? { match: { username: value.username.trim() } }
              : {}),
          };
          break;

        case 'dns_change':
          rule = {
            id,
            section: 'resolver',
            kind: 'modified',
            field: 'nameservers',
          };
          break;

        case 'port':
          rule = {
            id,
            section: 'listening_ports',
            operator: 'absent',
            match: {
              protocol: value.protocol,
              port: Number(value.port),
              ...(value.address.trim()
                ? { address: value.address.trim() }
                : {}),
            },
          };
          break;

        default:
          rule = JSON.parse(value.raw) as EngineRule;
      }

      if (
        !rule ||
        Array.isArray(rule) ||
        typeof rule !== 'object' ||
        typeof rule.id !== 'string' ||
        !rule.id.trim() ||
        typeof rule.section !== 'string' ||
        !rule.section.trim()
      ) {
        throw new Error(
          'Правило должно содержать непустые id и section.',
        );
      }

      if (this.data.otherIds.includes(rule.id)) {
        throw new Error('ID правила уже используется.');
      }

      if (
        this.data.phase === 'state_rules' &&
        typeof rule.operator !== 'string'
      ) {
        throw new Error(
          'Для проверки состояния нужен operator.',
        );
      }

      if (
        this.data.phase === 'change_rules' &&
        typeof rule.kind !== 'string'
      ) {
        throw new Error(
          'Для проверки изменений нужен kind.',
        );
      }

      if (
        ['file_bits', 'file_mode'].includes(this.template.value) &&
        !value.path.trim().startsWith('/')
      ) {
        throw new Error(
          'Путь должен быть абсолютным, начиная с /.',
        );
      }

      if (
        this.template.value === 'dns' &&
        !(rule.value as unknown[]).length
      ) {
        throw new Error('Укажите хотя бы один DNS-сервер.');
      }

      this.ref.close(rule);
    } catch (error) {
      this.error.set(
        error instanceof SyntaxError
          ? 'Некорректный JSON правила.'
          : error instanceof Error
            ? error.message
            : 'Не удалось сформировать правило.',
      );
    }
  }
}