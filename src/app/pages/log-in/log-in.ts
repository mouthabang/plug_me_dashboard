import { AfterViewInit, Component, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import { FormsModule, NgForm } from "@angular/forms";
import { apiErrorMessage } from "../../services/api-error";
import { OtpChallenge } from "../../services/api.models";
import { Auth } from "../../services/auth";
import { ToastService } from "../../services/toast";
import { environment } from "../../../environments/environment";
import { ForgotPassword } from "./forgot-password/forgot-password";

declare const google: any;

// GSI warns if initialize() runs more than once per page, so it is shared by every LogIn instance.
let googleInitialized = false;
let onGoogleCredential: () => void = () => {};

@Component({
  imports: [FormsModule, ForgotPassword],
  selector: "app-log-in",
  styleUrl: "./log-in.scss",
  templateUrl: "./log-in.html",
})
export class LogIn implements AfterViewInit {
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

  ngAfterViewInit() {
    // The API has no Google sign-in yet. The token must never be logged.
    onGoogleCredential = () => this.notAvailable("Signing in with Google");

    if (typeof google !== "undefined") {
      this.renderGoogleButton();
    } else {
      document
        .getElementById("gsi-client")
        ?.addEventListener("load", () => this.renderGoogleButton(), { once: true });
    }
  }

  private renderGoogleButton(): void {
    const container = document.getElementById("google-btn");
    if (!container) return;

    if (!googleInitialized) {
      google.accounts.id.initialize({
        client_id: environment.googleClientId,
        callback: () => onGoogleCredential(),
        auto_select: false,
      });
      googleInitialized = true;
    }

    google.accounts.id.renderButton(container, {
      theme: "outline",
      size: "large",
      // Google caps the width at 400px.
      width: Math.min(container.clientWidth || 400, 400),
    });
  }

  startReset(): void {
    this.error.set(null);
    this.notice.set(null);
    this.resetting.set(true);
  }

  onResetDone(message: string): void {
    this.resetting.set(false);
    this.password.set("");
    this.error.set(null);
    this.notice.set(message);
  }

  notAvailable(feature: string): void {
    this.notice.set(null);
    this.error.set(`${feature} isn't available yet.`);
  }

  togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  toggleKeepLoggedIn(): void {
    this.keepLoggedIn.update((v) => !v);
  }

  onSubmit(form: NgForm): void {
    if (form.invalid || this.submitting()) return;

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
            this.challenge.set(result.otp);
          }
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  onVerify(): void {
    const challenge = this.challenge();
    if (!challenge || this.submitting()) return;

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
          this.fail(error);
        },
      });
  }

  onResend(): void {
    const challenge = this.challenge();
    if (!challenge || this.submitting()) return;

    this.begin();
    this.auth.resendOtp(challenge.id).subscribe({
      next: (next) => {
        this.submitting.set(false);
        this.challenge.set(next);
        this.notice.set("A new code is on its way.");
      },
      error: (error: unknown) => this.fail(error),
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

  private fail(error: unknown): void {
    this.submitting.set(false);
    this.error.set(apiErrorMessage(error));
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
