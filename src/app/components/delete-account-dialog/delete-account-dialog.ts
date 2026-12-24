import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { apiErrorMessage } from "../../services/api-error";
import { User } from "../../services/api.models";
import { ToastService } from "../../services/toast";
import { UsersApi } from "../../services/users-api";

/** Asks before it deletes an account, and says why when the API refuses. Open it with `ask`. */
@Component({
  selector: "app-delete-account-dialog",
  templateUrl: "./delete-account-dialog.html",
})
export class DeleteAccountDialog {
  private readonly api = inject(UsersApi);
  private readonly toast = inject(ToastService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>("dialog");

  /** The account is gone. The list still has to load again. */
  readonly deleted = output<User>();

  readonly user = signal<User | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  ask(user: User): void {
    this.user.set(user);
    this.error.set(null);
    // Drawn first: the dialog gives the focus to Cancel when it opens.
    this.changes.detectChanges();
    this.dialog().nativeElement.showModal();
  }

  /** Esc doesn't close the dialog while the deletion is under way. */
  onCancel(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  remove(): void {
    const user = this.user();
    if (!user || this.busy()) return;

    this.busy.set(true);
    this.error.set(null);
    this.api.remove(user.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.dialog().nativeElement.close();
        this.toast.success(`${user.first_name} ${user.last_name}'s account was deleted.`);
        this.deleted.emit(user);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error));
      },
    });
  }
}
