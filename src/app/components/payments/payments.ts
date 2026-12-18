import { DatePipe, DecimalPipe } from "@angular/common";
import { Component, OnDestroy, OnInit, inject, signal } from "@angular/core";
import { Subject, Subscription, catchError, debounceTime, of, switchMap, tap } from "rxjs";
import { apiErrorMessage } from "../../services/api-error";
import {
  AdminPayment,
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  PaymentsPage,
} from "../../services/api.models";
import { PaymentsApi } from "../../services/payments-api";

const PAGE_SIZE = 25;

export const PURPOSE_LABELS: Record<PaymentPurpose, string> = {
  booking_fee: "Booking fee",
  subscription: "Subscription",
};

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  mpesa: "M-Pesa",
  ecocash: "EcoCash",
};

export const STATUS: Record<PaymentStatus, { label: string; style: string }> = {
  pending: { label: "Waiting", style: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400" },
  paid: { label: "Paid", style: "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-400" },
  failed: { label: "Failed", style: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400" },
  timed_out: { label: "Timed out", style: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300" },
  refunded: { label: "Refunded", style: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300" },
};

/** Every payment made through PlugMe, with the money taken in over the filter. */
@Component({
  imports: [DatePipe, DecimalPipe],
  selector: "app-payments",
  templateUrl: "./payments.html",
})
export class Payments implements OnInit, OnDestroy {
  private readonly api = inject(PaymentsApi);

  readonly purposes = Object.entries(PURPOSE_LABELS) as [PaymentPurpose, string][];
  readonly methods = Object.entries(METHOD_LABELS) as [PaymentMethod, string][];
  readonly statuses = (Object.keys(STATUS) as PaymentStatus[]).map(
    (value) => [value, STATUS[value].label] as const,
  );

  readonly result = signal<PaymentsPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search = signal("");
  readonly purpose = signal<PaymentPurpose | "">("");
  readonly status = signal<PaymentStatus | "">("");
  readonly method = signal<PaymentMethod | "">("");
  /** Local dates as the pickers give them: yyyy-mm-dd. */
  readonly from = signal("");
  readonly to = signal("");

  private page = 1;
  private readonly reload = new Subject<void>();
  private readonly typed = new Subject<void>();
  private readonly subscriptions = new Subscription();

  ngOnInit(): void {
    this.subscriptions.add(this.typed.pipe(debounceTime(300)).subscribe(() => this.goTo(1)));
    this.subscriptions.add(
      this.reload
        .pipe(
          tap(() => {
            this.loading.set(true);
            this.error.set(null);
          }),
          switchMap(() =>
            this.api
              .list({
                page: this.page,
                limit: PAGE_SIZE,
                q: this.search().trim(),
                purpose: this.purpose(),
                status: this.status(),
                method: this.method(),
                from: startOfDay(this.from()),
                to: endOfDay(this.to()),
              })
              .pipe(
                catchError((error: unknown) => {
                  this.error.set(apiErrorMessage(error));
                  return of(null);
                }),
              ),
          ),
        )
        .subscribe((result) => {
          this.loading.set(false);
          if (result) this.result.set(result);
        }),
    );
    this.reload.next();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.typed.next();
  }

  onFilter(filter: "purpose" | "status" | "method" | "from" | "to", event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    switch (filter) {
      case "purpose":
        this.purpose.set(value as PaymentPurpose | "");
        break;
      case "status":
        this.status.set(value as PaymentStatus | "");
        break;
      case "method":
        this.method.set(value as PaymentMethod | "");
        break;
      default:
        this[filter].set(value);
    }
    this.goTo(1);
  }

  hasFilters(): boolean {
    return !!(this.search() || this.purpose() || this.status() || this.method() || this.from() || this.to());
  }

  clearFilters(): void {
    this.search.set("");
    this.purpose.set("");
    this.status.set("");
    this.method.set("");
    this.from.set("");
    this.to.set("");
    this.goTo(1);
  }

  goTo(page: number): void {
    this.page = page;
    this.reload.next();
  }

  purposeLabel(payment: AdminPayment): string {
    return PURPOSE_LABELS[payment.purpose];
  }

  methodLabel(payment: AdminPayment): string {
    return METHOD_LABELS[payment.method];
  }

  statusOf(payment: AdminPayment): { label: string; style: string } {
    if (payment.status === "paid" && payment.refund_status === "pending") {
      return { label: "Refund sending", style: STATUS.pending.style };
    }
    if (payment.status === "paid" && payment.refund_status === "failed") {
      return { label: "Refund failed", style: STATUS.failed.style };
    }
    return STATUS[payment.status];
  }
}

/** A picked local day, from its first millisecond. */
function startOfDay(date: string): string | undefined {
  return date ? new Date(`${date}T00:00:00`).toISOString() : undefined;
}

/** A picked local day, to its last millisecond. */
function endOfDay(date: string): string | undefined {
  return date ? new Date(`${date}T23:59:59.999`).toISOString() : undefined;
}
