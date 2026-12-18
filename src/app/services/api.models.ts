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

/** One thing an admin did. Names are as they were at the time. */
export interface AuditLog {
  id: string;
  actor: { id: string | null; name: string; email: string | null };
  action: string;
  resource: { type: string | null; id: string | null; name: string | null };
  method: string;
  path: string;
  status_code: number;
  succeeded: boolean;
  ip_address: string | null;
  user_agent: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  /** False: hidden from clients and providers, with all its services. */
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** A job a category offers. No price: PlugMe never knows or sets job prices. */
export interface OfferedService {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  /** False: hidden from clients and providers. */
  is_active: boolean;
}

export interface ServiceInput {
  category_id: string;
  name: string;
  description: string | null;
}

export type VerificationStatus = "pending" | "verified" | "rejected";

/** A Lesotho ID or passport (required), or a trade certificate (optional). */
export type DocumentKind = "id_document" | "trade_document";

/** A verification document a provider uploaded. Its file is only served to admins. */
export interface ProviderDocument {
  id: string;
  kind: DocumentKind;
  /** image/webp for photos, application/pdf for PDFs. */
  content_type: string;
  size_bytes: number;
  created_at: string;
}

/** An admin's decision. A rejection needs a reason, which is texted to the provider. */
export type VerificationDecision =
  | { status: "verified" }
  | { status: "rejected"; reason: string };

/** Provider registration payload. Verification starts pending. */
export interface CreateProviderDto {
  user_id: string;
  category_id: string;
  experience_years: number;
  home_lat: number;
  home_lng: number;
  service_ids: string[];
}

/** A provider's details, with who they are and their category. */
export interface Provider {
  id: string;
  user_id: string;
  category_id: string;
  experience_years: number;
  verification_status: VerificationStatus;
  /** Why an admin rejected the documents, while rejected. */
  rejection_reason: string | null;
  /** When an admin last approved or rejected the provider. */
  reviewed_at: string | null;
  /** What clients read about the provider's work. */
  bio: string | null;
  /** How far from home the provider travels, in km. */
  service_radius_km: number;
  /** Rating count, average, Bayesian-weighted rating and Top Rated (Spec 6). */
  rating: { count: number; average: number | null; weighted: number; top_rated: boolean };
  is_available: boolean;
  created_at: string;
  user: {
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
    phone_number: string | null;
    profile_picture: string | null;
  };
  category: { id: string; name: string };
  /** The services the provider offers, by name. */
  services: { id: string; name: string }[];
}

export type ReportStatus = "open" | "resolved";
export type ReportReason =
  "no_show" | "unsafe" | "wrong_job" | "payment_dispute" | "other";

/** A problem a client or provider reported on a booking. */
export interface ProblemReport {
  id: string;
  reporter_name: string;
  reporter_phone: string | null;
  reporter_role: RoleName;
  booking_ref: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolved_at: string | null;
  created_at: string;
}

export type RefundBookingStatus = "declined" | "expired" | "cancelled";

/** A refund sent through the Mobile Money gateway: waiting for its answer, or refused. */
export type RefundSendStatus = "pending" | "failed";

/** A booking fee to send back to a client, with the Mobile Money number that paid it. */
export interface RefundDue {
  id: string;
  booking_ref: string;
  booking_status: RefundBookingStatus;
  client_name: string;
  /** In maloti. */
  amount: number;
  method: "mpesa" | "ecocash";
  phone_number: string;
  provider_reference: string | null;
  paid_at: string | null;
  refunded: boolean;
  /**
   * Where the gateway refund stands: null = not sent through the gateway yet,
   * 'pending' = sent and waiting for the gateway's answer, 'failed' = the gateway said no.
   */
  refund_status: RefundSendStatus | null;
  /** Why the last send failed, when refund_status is 'failed'. */
  refund_failure_reason: string | null;
  /** When an admin last pressed "Send refund" (ISO). */
  refund_requested_at: string | null;
}
