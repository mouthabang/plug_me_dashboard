/** The shapes the PlugMe API sends (see /api/docs on the API). */

export type RoleName = "client" | "provider" | "admin";
export type UserStatus = "active" | "suspended";

export interface User {
  id: string;
  role: { id: string; name: RoleName };
  first_name: string;
  last_name: string;
  email: string | null;
  phone_number: string | null;
  profile_picture: string | null;
  status: UserStatus;
  verified_at: string | null;
  created_at: string;
  last_login_at: string | null;
}

export interface Me extends User {
  permissions: string[];
}

export interface Page<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; last_page: number };
}

export interface OtpChallenge {
  id: string;
  sent_to: string;
  resend_at: string;
}

export interface Authenticated {
  status: "authenticated";
  access_token: string;
  /** Seconds. */
  expires_in: number;
  refresh_token?: string;
  refresh_expires_in?: number;
  user: Me;
}

export interface TokenRefresh {
  access_token: string;
  /** Seconds. */
  expires_in: number;
  refresh_token?: string;
  refresh_expires_in?: number;
}

export type LoginResult =
  Authenticated | { status: "otp_required"; otp: OtpChallenge };
