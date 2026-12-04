import type { AdminPermission, AdminRole } from "@/types/admin";

export interface AuthenticatedUserDTO {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  avatarUrl?: string | null;
  assignedAdminId?: string | null;
  assignedAdminName?: string | null;
  role: AdminRole;
  roleLabel: string;
  roleHindiLabel: string;
  permissions: AdminPermission[];
  lastLoginAt: string | null;
}

export interface AuthSessionSummary {
  sessionId: string;
  expiresAt: string;
  user: AuthenticatedUserDTO;
}

export type AuthFailureCode =
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_INACTIVE"
  | "ACCOUNT_LOCKED"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "CSRF_ORIGIN_MISMATCH"
  | "INVALID_CONTENT_TYPE"
  | "AUTH_STORAGE_UNAVAILABLE"
  | "UNAUTHENTICATED"
  | "OAUTH_NOT_CONFIGURED"
  | "OAUTH_STATE_INVALID"
  | "OAUTH_TOKEN_INVALID"
  | "EMAIL_NOT_VERIFIED"
  | "UNAUTHORIZED_GOOGLE_ACCOUNT"
  | "ACCOUNT_NOT_BOOTSTRAPPED"
  | "GOOGLE_SUBJECT_MISMATCH"
  | "PUBLIC_SIGNUP_FAILED";
