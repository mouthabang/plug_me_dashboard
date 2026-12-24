import { HttpErrorResponse } from "@angular/common/http";

/** An account that exists, but that the dashboard is not for. */
export class NotAdminError extends Error {
  override readonly name = "NotAdminError";
}

/** Signing in is locked for a while, after too many wrong passwords or codes. */
export function isAccountLocked(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.error?.code === "account_locked";
}

/** A message to show the user for a failed API call. */
export function apiErrorMessage(error: unknown): string {
  if (error instanceof NotAdminError) return error.message;
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return "Could not reach the Plug Me API.";
    // One message, or a list of them when validation fails.
    const message: unknown = error.error?.message;
    if (Array.isArray(message) && message.length > 0) return message.join(", ");
    if (error.status < 500 && typeof message === "string") return message;
    if (error.status === 429) return "Too many attempts. Please wait a while.";
  }
  return "Something went wrong. Please try again.";
}
