export type UserRole = "user" | "admin" | "super_admin";

export interface UserSummary {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
}

export interface AuthResponse {
  user: UserSummary;
  tokens: AuthTokens;
}

export interface PrivacyConsentState {
  analytics_opt_in: boolean;
  store_minimal_history: boolean;
  consent_version: string;
  updated_at: string;
}
