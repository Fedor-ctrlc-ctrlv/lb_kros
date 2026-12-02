export interface AnalysisSummary {
  changes: number;
  by_section: Record<string, number>;
  by_kind: Record<string, number>;

  checks: {
    pass: number;
    fail: number;
    unknown: number;
  };

  policy_evaluation: {
    status:
      | 'not_assigned'
      | 'no_rules'
      | 'evaluated'
      | 'not_recorded';
    reason?: string;
  };
}

export interface AnalysisItem {
  id: number;
  current_audit_id: number;
  baseline_audit_id: number;
  policy_id: number | null;
  engine_version: string;
  summary: AnalysisSummary;
  created_at: string;
}

export interface AnalysisRun extends AnalysisItem {
  policy_snapshot: unknown;
}

export interface HistoryPage {
  items: AnalysisItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface SnapshotChange {
  section: string;
  object_key: string;
  kind: string;
  field?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  before_object?: Record<string, unknown>;
  after_object?: Record<string, unknown>;
}

export interface PolicyCheck {
  phase: 'state' | 'change';
  rule_id: string;
  status: 'pass' | 'fail' | 'unknown';
  section: string;
  object_key?: string;
  expected?: unknown;
  actual?: unknown;
  reason?: string;
  change?: SnapshotChange;
}

export interface CoverageInfo {
  status: 'ok' | 'partial' | 'unknown';
  reason?: string;
}

export interface DetailsPage<T> {
  items: T[];
  limit: number;
  offset: number;
}

export interface ChangeFilters {
  section?: string;
  kind?: string;
}

export interface CheckFilters {
  section?: string;
  status?: string;
  phase?: string;
}