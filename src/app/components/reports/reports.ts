import { DatePipe } from "@angular/common";
import { Component, OnDestroy, OnInit, computed, inject, signal } from "@angular/core";
import { Subject, Subscription, catchError, of, switchMap, tap } from "rxjs";
import { apiErrorMessage } from "../../services/api-error";
import {
  Page,
  ProblemReport,
  ReportReason,
  ReportStatus,
} from "../../services/api.models";
import { ReportsApi } from "../../services/reports-api";
import { ToastService } from "../../services/toast";

const PAGE_SIZE = 25;

export const REASON_LABELS: Record<ReportReason, string> = {
  no_show: "Did not turn up",
  unsafe: "Unsafe work or damage to property",
  wrong_job: "Not the job agreed",
  payment_dispute: "A problem with the payment",
  other: "Something else",
};

/** Problems clients and providers reported on their bookings, for an admin to settle. */
@Component({
  imports: [DatePipe],
  selector: "app-reports",
  templateUrl: "./reports.html",
})
export class Reports implements OnInit, OnDestroy {
  private readonly api = inject(ReportsApi);
  private readonly toast = inject(ToastService);

  readonly filters: { value: ReportStatus | ""; label: string }[] = [
    { value: "open", label: "Open" },
    { value: "resolved", label: "Resolved" },
    { value: "", label: "All" },
  ];
  readonly status = signal<ReportStatus | "">("open");
  readonly result = signal<Page<ProblemReport> | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** The report waiting for a second click to confirm. */
  readonly confirming = signal<string | null>(null);
  /** The report being resolved, so a second click can't send it twice. */
  readonly resolving = signal<string | null>(null);
  /** The resolution being written: the note the reporter will see, and the refund. */
  readonly note = signal("");
  readonly refundFee = signal(false);
  readonly noteValid = computed(() => {
    const length = this.note().trim().length;
    return length >= 5 && length <= 1000;
  });

  private page = 1;
  private readonly reload = new Subject<void>();
  private subscription?: Subscription;

  ngOnInit(): void {
    this.subscription = this.reload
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
              status: this.status() || undefined,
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
      });
    this.reload.next();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  filterBy(status: ReportStatus | ""): void {
    this.status.set(status);
    this.result.set(null);
    this.goTo(1);
  }

  goTo(page: number): void {
    this.page = page;
    this.confirming.set(null);
    this.reload.next();
  }

  reason(report: ProblemReport): string {
    return REASON_LABELS[report.reason] ?? report.reason;
  }

  startResolving(report: ProblemReport): void {
    this.note.set("");
    this.refundFee.set(false);
    this.confirming.set(report.id);
  }

  resolve(report: ProblemReport): void {
    if (this.resolving() || !this.noteValid()) return;
    this.resolving.set(report.id);
    const refund = this.refundFee();
    this.api.resolve(report.id, this.note().trim(), refund).subscribe({
      next: () => {
        this.resolving.set(null);
        this.confirming.set(null);
        this.toast.success(
          refund
            ? `Report on ${report.booking_ref} resolved. Send the fee from Refunds.`
            : `Report on ${report.booking_ref} resolved`,
        );
        // The last one on a page leaves it empty: go back a page.
        const last = this.status() === "open" && this.result()?.data.length === 1;
        this.goTo(last ? Math.max(1, this.page - 1) : this.page);
      },
      error: (error: unknown) => {
        this.resolving.set(null);
        this.confirming.set(null);
        this.toast.error(apiErrorMessage(error));
      },
    });
  }
}
