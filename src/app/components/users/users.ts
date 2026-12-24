import { DatePipe } from "@angular/common";
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import {
  Subject,
  Subscription,
  catchError,
  debounceTime,
  of,
  switchMap,
  tap,
} from "rxjs";
import { apiErrorMessage } from "../../services/api-error";
import { Page, RoleName, User } from "../../services/api.models";
import { Auth } from "../../services/auth";
import { ToastService } from "../../services/toast";
import { UsersApi } from "../../services/users-api";

const PAGE_SIZE = 20;

/** The users of the platform, or of one role, with search, suspension and deletion. */
@Component({
  imports: [DatePipe],
  selector: "app-users",
  styleUrl: "./users.scss",
  templateUrl: "./users.html",
})
export class Users implements OnInit, OnDestroy {
  private readonly api = inject(UsersApi);
  private readonly me = inject(Auth).user;
  private readonly toast = inject(ToastService);
  private readonly changes = inject(ChangeDetectorRef);

  readonly heading = input("Users");
  /** Lists only this role. */
  readonly role = input<RoleName>();

  readonly result = signal<Page<User> | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** The id of the user being changed or deleted. */
  readonly saving = signal<string | null>(null);
  readonly search = signal("");
  /** The user that the dialog asks about. */
  readonly deleting = signal<User | null>(null);
  readonly deleteError = signal<string | null>(null);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>("title");
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>("deleteDialog");

  private page = 1;
  private readonly reload = new Subject<void>();
  private readonly typed = new Subject<void>();
  private readonly subscriptions = new Subscription();

  ngOnInit(): void {
    this.subscriptions.add(
      this.typed.pipe(debounceTime(300)).subscribe(() => this.goTo(1)),
    );
    this.subscriptions.add(
      this.reload
        .pipe(
          tap(() => {
            this.loading.set(true);
            this.error.set(null);
          }),
          // Drops the answer of an older search that arrives late.
          switchMap(() =>
            this.api
              .list({
                page: this.page,
                limit: PAGE_SIZE,
                role: this.role(),
                search: this.search().trim(),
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

  goTo(page: number): void {
    this.page = page;
    this.reload.next();
  }

  /** The API refuses to let admins suspend or delete themselves. */
  isSelf(user: User): boolean {
    return user.id === this.me()?.id;
  }

  askDelete(user: User): void {
    this.deleting.set(user);
    this.deleteError.set(null);
    // Drawn first: the dialog gives the focus to Cancel when it opens.
    this.changes.detectChanges();
    this.dialog().nativeElement.showModal();
  }

  /** Esc doesn't close the dialog while the deletion is under way. */
  onCancel(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  remove(): void {
    const user = this.deleting();
    if (!user || this.saving()) return;

    this.saving.set(user.id);
    this.deleteError.set(null);
    this.api.remove(user.id).subscribe({
      next: () => {
        this.saving.set(null);
        this.dialog().nativeElement.close();
        // The button that had the focus goes with the row.
        this.title().nativeElement.focus();
        this.toast.success(`${user.first_name} ${user.last_name}'s account was deleted.`);
        // Don't stay on a page that the deletion emptied.
        if (this.result()?.data.length === 1 && this.page > 1) this.page--;
        this.reload.next();
      },
      error: (error: unknown) => {
        this.saving.set(null);
        this.deleteError.set(apiErrorMessage(error));
      },
    });
  }

  toggleStatus(user: User): void {
    if (this.saving()) return;

    this.saving.set(user.id);
    this.error.set(null);
    this.api
      .setStatus(user.id, user.status === "active" ? "suspended" : "active")
      .subscribe({
        next: ({ status }) => {
          this.saving.set(null);
          this.result.update(
            (result) =>
              result && {
                ...result,
                data: result.data.map((item) =>
                  item.id === user.id ? { ...item, status } : item,
                ),
              },
          );
        },
        error: (error: unknown) => {
          this.saving.set(null);
          this.error.set(apiErrorMessage(error));
        },
      });
  }
}
