export interface PendingRegistrationRow {
  email: string;
  password_hash: string;
  full_name: string;
  verification_code: string;
  expires_at: string;
  attempts: number;
  session_token: string;
  created_at: string;
}

export interface PendingRegistrationInsert {
  email: string;
  password_hash: string;
  full_name: string;
  verification_code: string;
  expires_at: string;
  attempts?: number;
  session_token: string;
}

export type PendingRegistrationUpdate = Partial<Omit<PendingRegistrationInsert, 'email'>>;
