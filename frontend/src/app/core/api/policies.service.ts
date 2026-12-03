import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  EnginePolicy,
  Policy,
  PolicyInput,
} from './policy.model';

export type { PolicySummary } from './policy.model';

@Injectable({ providedIn: 'root' })
export class PoliciesService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/v1/policies';

  list() {
    return this.http.get<Policy[]>(this.url);
  }

  get(id: number) {
    return this.http.get<Policy>(`${this.url}/${id}`);
  }

  create(input: PolicyInput) {
    return this.http.post<Policy>(this.url, input);
  }

  update(id: number, input: PolicyInput) {
    return this.http.patch<Policy>(
      `${this.url}/${id}`,
      input,
    );
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  saveDefinition(id: number, definition: EnginePolicy) {
    return this.http.put<EnginePolicy>(
      `${this.url}/${id}/engine`,
      definition,
    );
  }
}