import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

export interface AuditRecord {
  id: number;
  host_id: number;
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  snapshot_version: string;
  snapshot_created_at: string;
  created_at: string;
}

export interface SnapshotSummary {
  audit_id: number;
  files: number;
  users: number;
  groups: number;
  services: number;
  cron_jobs: number;
}

@Injectable({ providedIn: 'root' })
export class SnapshotsService {
  private readonly http = inject(HttpClient);

list(hostId: number, from?: string, to?: string) {
  let params = new HttpParams();

  if (from && to) {
    params = params
      .set('from', from)
      .set('to', to);
  }

  return this.http.get<AuditRecord[]>(
    `/api/v1/hosts/${hostId}/audits`,
    { params },
  );
}

  get(id: number) {
  return this.http.get<AuditRecord>(
    `/api/v1/audits/${id}`,
  );
}


  upload(hostId: number, file: File) {
    return this.http.post<AuditRecord>(
      `/api/v1/hosts/${hostId}/snapshots`,
      file,
      {
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );
  }

  setBaseline(hostId: number, auditId: number) {
    return this.http.put<AuditRecord>(
      `/api/v1/hosts/${hostId}/baseline`,
      { audit_id: auditId },
    );
  }

  clearBaseline(hostId: number) {
    return this.http.delete<void>(
      `/api/v1/hosts/${hostId}/baseline`,
    );
  }

  summary(auditId: number) {
    return this.http.get<SnapshotSummary>(
      `/api/v1/audits/${auditId}/summary`,
    );
  }

  download(auditId: number) {
    return this.http.get(
      `/api/v1/audits/${auditId}/snapshot`,
      { responseType: 'blob' },
    );
  }
}