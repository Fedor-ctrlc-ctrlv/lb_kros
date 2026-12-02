import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Host, HostInput } from './host.model';

@Injectable({ providedIn: 'root' })
export class HostsService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/v1/hosts';

  list() {
    return this.http.get<Host[]>(this.url);
  }

  get(id: number) {
    return this.http.get<Host>(`${this.url}/${id}`);
  }

  create(input: HostInput) {
    return this.http.post<Host>(this.url, input);
  }

  update(id: number, input: HostInput) {
    return this.http.patch<Host>(`${this.url}/${id}`, input);
  }

  assignPolicy(id: number, policyId: number | null) {
  return this.http.patch<Host>(
    `${this.url}/${id}`,
    { policy_id: policyId },
  );
}

  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}