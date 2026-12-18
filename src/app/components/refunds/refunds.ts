import { DatePipe } from "@angular/common";
import {
  Component,
  ElementRef,
  OnInit,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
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

/** What a confirmation is for: sending through the gateway, or marking as sent by hand. */
export type RefundAction = "send" | "mark";

/**
 * Booking fees to send back to clients. An admin presses "Send refund" to pay the fee back
 * through the Mobile Money gateway (nothing is sent on its own), or marks it as sent by hand
 * when the money went back outside PlugMe.
 */
@Component({
  imports: [DatePipe],
  selector: "app-refunds",
  templateUrl: "./refunds.html",
})
export class Refunds implements OnInit {
  private readonly api = inject(RefundsApi);
  private readonly toast = inject(ToastService);
  /** The confirm's "Yes" button. Focused when it opens, so keyboard users land on it. */
  private readonly confirmYes =
    viewChild<ElementRef<HTMLButtonElement>>("confirmYes");

  constructor() {
    effect(() => this.confirmYes()?.nativeElement.focus());
  }

  readonly due = signal<RefundDue[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** The fee and action waiting for a second click to confirm. */
  readonly confirming = signal<{ id: string; action: RefundAction } | null>(
    null,
  );
  /** The fee with a request in flight. Every action waits for it, so nothing is sent twice. */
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

  /** M15.00, the way the gateway prompt shows it. */
  amount(fee: RefundDue): string {
    return `M${fee.amount.toFixed(2)}`;
  }

  isConfirming(fee: RefundDue, action: RefundAction): boolean {
    const current = this.confirming();
    return current?.id === fee.id && current.action === action;
  }

  confirm(fee: RefundDue, action: RefundAction): void {
    if (this.sending()) return;
    this.confirming.set({ id: fee.id, action });
  }

  /** Asks the gateway to pay the fee back. The gateway confirms later, so it shows as pending. */
  send(fee: RefundDue): void {
    if (this.sending() || fee.refund_status === "pending") return;
    this.sending.set(fee.id);
    this.api.send(fee.id).subscribe({
      next: (result) => {
        this.sending.set(null);
        this.confirming.set(null);
        if (result?.refund_status === "failed") {
          this.toast.error(
            result.refund_failure_reason ??
              `The refund for ${fee.booking_ref} was not sent`,
          );
        } else {
          this.toast.success(
            `${this.amount(fee)} for ${fee.booking_ref} is on its way to ${fee.phone_number}`,
          );
        }
        this.load();
      },
      error: (error: unknown) => {
        this.sending.set(null);
        this.confirming.set(null);
        this.toast.error(apiErrorMessage(error));
        // Another admin may have sent it already, so show the current list.
        this.load();
      },
    });
  }

  markSent(fee: RefundDue): void {
    if (this.sending()) return;
    this.sending.set(fee.id);
    this.api.markRefunded(fee.id).subscribe({
      next: () => {
        this.sending.set(null);
        this.confirming.set(null);
        this.toast.success(
          `${this.amount(fee)} for ${fee.booking_ref} marked as sent back`,
        );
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
