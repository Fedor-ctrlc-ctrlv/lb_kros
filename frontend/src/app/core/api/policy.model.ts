export type RulePhase = 'state_rules' | 'change_rules';

export interface EngineRule {
  id: string;
  section: string;
  match?: Record<string, unknown>;
  field?: string;
  operator?: string;
  value?: unknown;
  kind?: string;
  [key: string]: unknown;
}

export interface EnginePolicy {
  state_rules: EngineRule[] | null;
  change_rules: EngineRule[] | null;
  [key: string]: unknown;
}

export interface PolicySummary {
  id: number;
  name: string;
  description: string;
  configured: boolean;
  state_rule_count: number;
  change_rule_count: number;
}

export interface Policy extends PolicySummary {
  engine_policy: EnginePolicy | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyInput {
  name: string;
  description: string;
}

export function policyDraft(
  policy: EnginePolicy | null,
): EnginePolicy {
  return {
    ...structuredClone(policy ?? {}),
    state_rules: structuredClone(policy?.state_rules ?? []),
    change_rules: structuredClone(policy?.change_rules ?? []),
  };
}