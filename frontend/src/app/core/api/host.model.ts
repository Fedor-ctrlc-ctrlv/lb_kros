export interface Host {
  id: number;
  name: string;
  hostname: string;
  description: string;
  os: string;
  kernel: string;
  architecture: string;
  policy_id: number | null;
  baseline_audit_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface HostInput {
  name: string;
  hostname: string;
  description: string;
  os: string;
  kernel: string;
  architecture: string;
}