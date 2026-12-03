import { AfterViewInit, Component, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import { FormsModule, NgForm } from "@angular/forms";
import { apiErrorMessage } from "../../services/api-error";
import { OtpChallenge } from "../../services/api.models";
import { Auth } from "../../services/auth";

declare const google: any;

@Component({
  imports: [FormsModule],
  selector: "app-log-in",
  styleUrl: "./log-in.scss",
  templateUrl: "./log-in.html",
})
export class LogIn implements AfterViewInit {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  clientId =
    "170568683405-soeutvickbsgg9iu2mu75capevak6pne.apps.googleusercontent.com";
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

  ngAfterViewInit() {
    // Ensure google object exists (script loaded)
    if (typeof google !== "undefined") {
      google.accounts.id.initialize({
        client_id: this.clientId,
        // The API has no Google sign-in yet. The token must never be logged.
        callback: () => this.notAvailable("Signing in with Google"),
        auto_select: false,
      });

      google.accounts.id.renderButton(document.getElementById("google-btn"), {
        theme: "outline",
        size: "large",
      });
    }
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
            void this.router.navigateByUrl("/dashboard");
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
        next: () => {
          this.submitting.set(false);
          void this.router.navigateByUrl("/dashboard");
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
}
