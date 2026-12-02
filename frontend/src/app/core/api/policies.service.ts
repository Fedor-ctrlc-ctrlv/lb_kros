import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface PolicySummary {
  id: number;
  name: string;
  description: string;
  configured: boolean;
  state_rule_count: number;
  change_rule_count: number;
}

@Injectable({ providedIn: 'root' })
export class PoliciesService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<PolicySummary[]>('/api/v1/policies');
  }
}