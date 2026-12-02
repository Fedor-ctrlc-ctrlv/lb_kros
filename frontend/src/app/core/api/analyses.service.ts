import {
  HttpClient,
  HttpParams,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  AnalysisRun,
  HistoryPage,
  SnapshotChange,
  PolicyCheck,
  CoverageInfo,
  DetailsPage,
  ChangeFilters,
  CheckFilters,
} from './analysis.model';

// Сохраняет существующие импорты страницы машины.
export type {
  AnalysisItem,
  AnalysisSummary,
  HistoryPage,
} from './analysis.model';

@Injectable({ providedIn: 'root' })
export class AnalysesService {
  private readonly http = inject(HttpClient);

  create(auditId: number) {
    return this.http.post<AnalysisRun>(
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

  get(id: number) {
    return this.http.get<AnalysisRun>(
      `/api/v1/analyses/${id}`,
    );
  }

  coverage(id: number) {
    return this.http.get<Record<string, CoverageInfo>>(
      `/api/v1/analyses/${id}/coverage`,
    );
  }

  changes(
    id: number,
    filters: ChangeFilters = {},
    limit = 21,
    offset = 0,
  ) {
    const params = new HttpParams()
      .set('limit', limit)
      .set('offset', offset)
      .set('section', filters.section ?? '')
      .set('kind', filters.kind ?? '');

    return this.http.get<DetailsPage<SnapshotChange>>(
      `/api/v1/analyses/${id}/changes`,
      { params },
    );
  }

  checks(
    id: number,
    filters: CheckFilters = {},
    limit = 21,
    offset = 0,
  ) {
    const params = new HttpParams()
      .set('limit', limit)
      .set('offset', offset)
      .set('section', filters.section ?? '')
      .set('status', filters.status ?? '')
      .set('phase', filters.phase ?? '');

    return this.http.get<DetailsPage<PolicyCheck>>(
      `/api/v1/analyses/${id}/checks`,
      { params },
    );
  }
}