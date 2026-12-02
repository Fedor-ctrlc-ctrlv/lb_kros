export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
}

export interface CurrentUser {
  id: number;
  username: string;
  role: 'ADMIN' | 'USER';
}

export interface StoredSession {
  token: string;
  expiresAt: string;
}