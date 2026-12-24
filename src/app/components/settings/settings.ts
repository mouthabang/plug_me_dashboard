import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from "@angular/core";
import { apiErrorMessage } from "../../services/api-error";
import { PlatformSettingsApi } from "../../services/platform-settings-api";
import { ToastService } from "../../services/toast";

/** Today in Lesotho, where the free period is counted, as yyyy-mm-dd. */
export function todayInLesotho(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Maseru" }).format(now);
}

/** "31 December 2026", the same in every time zone. `days` moves it on. */
export function dayLabel(date: string, days = 0): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** What admins set for the whole platform: until when providers are listed for free. */
@Component({
  selector: "app-settings",
  templateUrl: "./settings.html",
})
export class Settings implements OnInit {
  private readonly api = inject(PlatformSettingsApi);
  private readonly toast = inject(ToastService);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>("field");
  private readonly endDialog = viewChild.required<ElementRef<HTMLDialogElement>>("endDialog");

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  /** The last free day that is saved. Null when there is none. */
  readonly saved = signal<string | null>(null);
  readonly dateError = signal<string | null>(null);

  readonly today = signal(todayInLesotho());
  readonly running = computed(() => {
    const until = this.saved();
    return until !== null && until >= this.today();
  });
  readonly lastDay = computed(() => dayLabel(this.saved() ?? this.today()));
  readonly payFrom = computed(() => dayLabel(this.saved() ?? this.today(), 1));

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.get().subscribe({
      next: (settings) => {
        this.today.set(todayInLesotho());
        this.saved.set(settings.free_subscription_until);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  save(event: Event): void {
    event.preventDefault();
    const input = this.field()?.nativeElement;
    if (!input || this.saving()) return;
    // The page may have been open since yesterday.
    this.today.set(todayInLesotho());
    // Half a date, such as 31 February, reads as empty.
    const problem = !input.value
      ? "Choose the last free day."
      : input.value < this.today()
        ? "Choose today or a later day. To stop now, use “End it now”."
        : null;
    this.dateError.set(problem);
    if (problem) {
      input.focus();
      return;
    }
    this.change(input.value);
  }

  askToEnd(): void {
    this.endDialog().nativeElement.showModal();
  }

  end(): void {
    this.change(null);
  }

  /** Esc must not hide a change that is on its way. */
  onCancel(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  private change(date: string | null): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.api.setFreeUntil(date).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.saved.set(settings.free_subscription_until);
        this.endDialog().nativeElement.close();
        this.toast.success(
          date
            ? `Providers are free until ${dayLabel(date)}.`
            : "The free period has ended. Providers now pay M50 a year.",
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.endDialog().nativeElement.close();
        this.toast.error(apiErrorMessage(error));
      },
    });
  }
}
