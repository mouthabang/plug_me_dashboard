import { HttpErrorResponse } from "@angular/common/http";
import { DestroyRef, Service, Signal, computed, inject, signal } from "@angular/core";
import { apiErrorMessage, isAccountLocked } from "./api-error";
import { OtpChallenge } from "./api.models";

/** 75 seconds as 01:15. */
export function clockTime(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}

/**
 * How long until something the API blocked can be tried again. The API keeps the block
 * itself: after a refresh of the page, the next try is refused and starts the countdown
 * where it was.
 */
@Service()
export class RetryWait {
  /** When each blocked thing opens again. */
  private readonly opensAt = signal<Readonly<Record<string, number>>>({});
  private readonly now = signal(Date.now());
  private clock?: ReturnType<typeof setInterval>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.clock));
  }

  /** Counts down if the API said how long to wait. Returns whether it did. */
  start(key: string, error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse) || error.status !== 429) return false;
    const seconds = Number(error.headers.get("Retry-After"));
    if (!(seconds > 0)) return false;
    this.until(key, Date.now() + seconds * 1000);
    return true;
  }

  until(key: string, time: number): void {
    this.now.set(Date.now());
    this.opensAt.update((all) => ({ ...all, [key]: time }));
    this.clock ??= setInterval(() => this.tick(), 1000);
  }

  /** What is left of the wait, as 04:59, or `null` when it can be tried. */
  left(key: string): string | null {
    const ms = (this.opensAt()[key] ?? 0) - this.now();
    return ms > 0 ? clockTime(Math.ceil(ms / 1000)) : null;
  }

  clear(key: string): void {
    this.opensAt.update((all) => ({ ...all, [key]: 0 }));
  }

  private tick(): void {
    // The time, not a count of ticks: browsers slow those down in a hidden tab.
    const now = Date.now();
    this.now.set(now);
    if (Object.values(this.opensAt()).every((time) => time <= now)) {
      clearInterval(this.clock);
      this.clock = undefined;
      this.opensAt.set({});
    }
  }
}

/** The waits around one emailed code: before it can be confirmed, and before another is sent. */
export class CodeWait {
  /** The code that was guessed at too often. The API never takes it again, only a new one. */
  private readonly deadCode = signal<string | null>(null);

  readonly needsNewCode = computed(
    () => !!this.challenge() && this.challenge()?.id === this.deadCode(),
  );
  /** What is left before another code can be sent. */
  readonly resendIn = computed(() => this.waits.left(`resend:${this.challenge()?.id}`));
  /** What is left before the main button works again. */
  readonly retryIn = computed(
    () =>
      this.waits.left(`code:${this.challenge()?.id}`) ??
      (this.needsNewCode() ? this.resendIn() : null),
  );

  constructor(
    private readonly waits: RetryWait,
    private readonly challenge: Signal<OtpChallenge | null>,
  ) {}

  /** A code was sent: another one can be after a minute. */
  sent({ id, resend_at }: OtpChallenge): void {
    this.waits.until(`resend:${id}`, Date.parse(resend_at));
  }

  /** The code was refused. `isDead`: on every block, not only when the API says so. */
  refused(error: unknown, isDead = isAccountLocked(error)): boolean {
    const id = this.challenge()?.id;
    if (!id || !this.waits.start(`code:${id}`, error)) return false;
    if (isDead) this.deadCode.set(id);
    return true;
  }

  /** Another code was refused. A locked account can't confirm the one it has either. */
  resendRefused(error: unknown): boolean {
    return isAccountLocked(error)
      ? this.refused(error)
      : this.waits.start(`resend:${this.challenge()?.id}`, error);
  }
}

/** Without the time to wait, which the button counts down. */
export function blockedMessage(error: unknown): string {
  return apiErrorMessage(error).replace(/\s*Try again in \d+ minutes?\.$/, "");
}
