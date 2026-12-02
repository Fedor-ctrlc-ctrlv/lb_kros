import {
  HttpClient,
  HttpParams,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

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

export interface HistoryPage {
  items: AnalysisItem[];
  total: number;
  limit: number;
  offset: number;
}

@Injectable({ providedIn: 'root' })
export class AnalysesService {
  private readonly http = inject(HttpClient);

  create(auditId: number) {
    return this.http.post<AnalysisItem>(
      `/api/v1/audits/${auditId}/analyses`,
      null,
    );
  }

  byHost(hostId: number, limit = 20, offset = 0) {
    const params = new HttpParams()
      .set('limit', limit)
      .set('offset', offset);

    return this.http.get<HistoryPage>(
      `/api/v1/hosts/${hostId}/analyses`,
      { params },
    );
  }
}