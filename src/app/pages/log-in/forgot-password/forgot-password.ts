import {
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { apiErrorMessage } from "../../../services/api-error";
import { OtpChallenge } from "../../../services/api.models";
import { Auth } from "../../../services/auth";
import { CodeWait, RetryWait, blockedMessage } from "../../../services/retry-wait";

const MIN_PASSWORD_LENGTH = 8;

/** Sends a code to the account's email, then sets a new password with it. */
@Component({
  imports: [FormsModule],
  selector: "app-forgot-password",
  styleUrl: "./forgot-password.scss",
  templateUrl: "./forgot-password.html",
})
export class ForgotPassword implements OnInit {
  private readonly auth = inject(Auth);

  /** What was typed on the sign-in form, to start from. */
  readonly initialEmail = input("");
  /** Emits the message to show on the sign-in form. */
  readonly done = output<string>();
  readonly cancel = output<void>();

  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  readonly email = signal("");
  readonly challenge = signal<OtpChallenge | null>(null);
  readonly code = signal("");
  readonly password = signal("");
  readonly passwordConfirm = signal("");
  readonly showPassword = signal(false);

  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly passwordsDiffer = computed(
    () => this.passwordConfirm() !== "" && this.password() !== this.passwordConfirm(),
  );
  readonly canReset = computed(
    () =>
      /^\d{6}$/.test(this.code().trim()) &&
      this.password().length >= MIN_PASSWORD_LENGTH &&
      this.password() === this.passwordConfirm(),
  );

  private readonly waits = inject(RetryWait);
  readonly codeWait = new CodeWait(this.waits, this.challenge);
  private readonly accountKey = computed(() => `forgot:${this.email().trim().toLowerCase()}`);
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

  ngOnInit(): void {
    this.email.set(this.initialEmail());
  }

  onSendCode(): void {
    const email = this.email().trim();
    if (!email || this.submitting() || this.retryIn()) return;

    const key = this.accountKey();
    this.begin();
    this.auth.forgotPassword(email).subscribe({
      next: (challenge) => {
        this.submitting.set(false);
        this.codeWait.sent(challenge);
        this.challenge.set(challenge);
      },
      error: (error: unknown) => this.fail(error, this.waits.start(key, error)),
    });
  }

  onReset(): void {
    const challenge = this.challenge();
    if (!challenge || this.submitting() || this.retryIn()) return;
    if (this.codeWait.needsNewCode()) {
      this.onResend();
      return;
    }
    if (!this.canReset()) return;

    this.begin();
    this.auth
      .resetPassword(
        challenge.id,
        this.code().trim(),
        this.password(),
        this.passwordConfirm(),
      )
      .subscribe({
        next: ({ message }) => {
          this.submitting.set(false);
          this.done.emit(message);
        },
        error: (error: unknown) => {
          this.code.set("");
          // Every guess at this code was used up, whoever the account is.
          this.fail(error, this.codeWait.refused(error, true));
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

  onChangeEmail(): void {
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
}
