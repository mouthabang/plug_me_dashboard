import { Component, computed, effect, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import { FormsModule, NgForm } from "@angular/forms";
import { apiErrorMessage } from "../../services/api-error";
import { OtpChallenge } from "../../services/api.models";
import { Auth } from "../../services/auth";
import { CodeWait, RetryWait, blockedMessage } from "../../services/retry-wait";
import { ToastService } from "../../services/toast";
import { ForgotPassword } from "./forgot-password/forgot-password";

@Component({
  imports: [FormsModule, ForgotPassword],
  selector: "app-log-in",
  styleUrl: "./log-in.scss",
  templateUrl: "./log-in.html",
})
/** Admins sign in with their email or phone number and password: the API has no other way. */
export class LogIn {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly showPassword = signal(false);
  readonly keepLoggedIn = signal(false);

  readonly email = signal("");
  readonly password = signal("");

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  /** Set on an account's first sign-in, which a code has to confirm. */
  readonly challenge = signal<OtpChallenge | null>(null);
  readonly code = signal("");

  readonly resetting = signal(false);

  private readonly waits = inject(RetryWait);
  readonly codeWait = new CodeWait(this.waits, this.challenge);
  /** Each account has its own wait: another one can be tried meanwhile. */
  private readonly accountKey = computed(() => `sign-in:${this.email().trim().toLowerCase()}`);
  /** What is left before the button of the form on screen works again, as 04:59. */
  readonly retryIn = computed(() =>
    this.challenge() ? this.codeWait.retryIn() : this.waits.left(this.accountKey()),
  );
  /** The message is about a block, and goes with it. */
  private blocked = false;

  constructor() {
    effect(() => {
      if (this.retryIn() || this.codeWait.resendIn() || !this.blocked) return;
      this.blocked = false;
      this.error.set(null);
    });
  }

  readonly year = new Date().getFullYear();
  /** The services and colours of the PlugMe logo artwork. */
  readonly services = [
    { name: "Plumbing", color: "#1ba1e2" },
    { name: "Electricity", color: "#ffc107" },
    { name: "General repairs", color: "#43a047" },
    { name: "Painting", color: "#9c4dcc" },
    { name: "HVAC", color: "#26c6da" },
    { name: "Security", color: "#ff8a00" },
    { name: "Public services", color: "#64b5f6" },
  ];

  startReset(): void {
    this.error.set(null);
    this.notice.set(null);
    this.resetting.set(true);
  }

  onResetDone(message: string): void {
    this.resetting.set(false);
    // A new password also ends the lock of the old one.
    this.waits.clear(this.accountKey());
    this.password.set("");
    this.error.set(null);
    this.notice.set(message);
  }

  togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  toggleKeepLoggedIn(): void {
    this.keepLoggedIn.update((v) => !v);
  }

  onSubmit(form: NgForm): void {
    if (form.invalid || this.submitting() || this.retryIn()) return;

    const key = this.accountKey();
    this.begin();
    this.auth
      .login(this.email().trim(), this.password(), this.keepLoggedIn())
      .subscribe({
        next: (result) => {
          this.submitting.set(false);
          if (result.status === "authenticated") {
            this.showLastLoginToast(result.user.last_login_at);
            setTimeout(() => {
              void this.router.navigateByUrl("/dashboard");
            }, 500);
          } else {
            this.password.set("");
            this.codeWait.sent(result.otp);
            this.challenge.set(result.otp);
          }
        },
        error: (error: unknown) => this.fail(error, this.waits.start(key, error)),
      });
  }

  onVerify(): void {
    const challenge = this.challenge();
    if (!challenge || this.submitting() || this.retryIn()) return;
    if (this.codeWait.needsNewCode()) {
      this.onResend();
      return;
    }

    this.begin();
    this.auth
      .verifyOtp(challenge.id, this.code().trim(), this.keepLoggedIn())
      .subscribe({
        next: (result) => {
          this.submitting.set(false);
          this.showLastLoginToast(result.user.last_login_at);
          setTimeout(() => {
            void this.router.navigateByUrl("/dashboard");
          }, 500);
        },
        error: (error: unknown) => {
          this.code.set("");
          this.fail(error, this.codeWait.refused(error));
        },
      });
  }

  onResend(): void {
    const challenge = this.challenge();
    if (!challenge || this.submitting() || this.codeWait.resendIn()) return;

    this.begin();
    this.auth.resendOtp(challenge.id).subscribe({
      next: (next) => {
        this.submitting.set(false);
        this.codeWait.sent(next);
        this.code.set("");
        this.challenge.set(next);
        this.notice.set("A new code is on its way.");
      },
      error: (error: unknown) => this.fail(error, this.codeWait.resendRefused(error)),
    });
  }

  onBack(): void {
    this.challenge.set(null);
    this.code.set("");
    this.error.set(null);
    this.notice.set(null);
  }

  private begin(): void {
    this.submitting.set(true);
    this.error.set(null);
    this.notice.set(null);
  }

  /** `isBlocked`: a button counts down until it can be tried again. */
  private fail(error: unknown, isBlocked: boolean): void {
    this.submitting.set(false);
    this.error.set(isBlocked ? blockedMessage(error) : apiErrorMessage(error));
    this.blocked = isBlocked;
  }

  private showLastLoginToast(lastLoginAt: string | null): void {
    if (!lastLoginAt) {
      this.toast.info("Welcome! This is your first login.");
      return;
    }

    const lastLogin = new Date(lastLoginAt);
    const now = new Date();
    const diffMs = now.getTime() - lastLogin.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    let timeAgo: string;
    if (diffDays > 0) {
      timeAgo = `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
    } else if (diffHours > 0) {
      timeAgo = `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
    } else {
      const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      timeAgo =
        diffMinutes < 1
          ? "just now"
          : `${diffMinutes} minute${diffMinutes > 1 ? "s" : ""} ago`;
    }

    const dateStr = lastLogin.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: lastLogin.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
    const timeStr = lastLogin.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });

    this.toast.info(`Last login: ${dateStr} at ${timeStr} (${timeAgo})`);
  }
}
