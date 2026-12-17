import { DatePipe } from "@angular/common";
import { Component, OnInit, inject, signal } from "@angular/core";
import { apiErrorMessage } from "../../services/api-error";
import { RefundBookingStatus, RefundDue } from "../../services/api.models";
import { RefundsApi } from "../../services/refunds-api";
import { ToastService } from "../../services/toast";

export const METHOD_LABELS: Record<RefundDue["method"], string> = {
  mpesa: "M-Pesa",
  ecocash: "EcoCash",
};

export const STATUS_LABELS: Record<RefundBookingStatus, string> = {
  declined: "Declined by the provider",
  expired: "No answer from the provider",
  cancelled: "Cancelled by the provider",
};

/** Booking fees to send back to clients. An admin sends the money by hand, then marks it here. */
@Component({
  imports: [DatePipe],
  selector: "app-refunds",
  templateUrl: "./refunds.html",
})
export class Refunds implements OnInit {
  private readonly api = inject(RefundsApi);
  private readonly toast = inject(ToastService);

  readonly due = signal<RefundDue[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** The fee waiting for a second click to confirm. */
  readonly confirming = signal<string | null>(null);
  /** The fee being marked, so a second click can't send it twice. */
  readonly sending = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().subscribe({
      next: (due) => {
        this.due.set(due);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  method(fee: RefundDue): string {
    return METHOD_LABELS[fee.method] ?? fee.method;
  }

  status(fee: RefundDue): string {
    return STATUS_LABELS[fee.booking_status] ?? fee.booking_status;
  }

  markSent(fee: RefundDue): void {
    if (this.sending()) return;
    this.sending.set(fee.id);
    this.api.markRefunded(fee.id).subscribe({
      next: () => {
        this.sending.set(null);
        this.confirming.set(null);
        this.toast.success(`M${fee.amount} for ${fee.booking_ref} marked as sent back`);
        this.load();
      },
      error: (error: unknown) => {
        this.sending.set(null);
        this.confirming.set(null);
        this.toast.error(apiErrorMessage(error));
        // Someone else may have marked it already, so show the current list.
        this.load();
      },
    });
  }
}
