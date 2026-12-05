import { DatePipe } from "@angular/common";
import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  input,
  signal,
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
import { Page, User } from "../../services/api.models";
import { Auth } from "../../services/auth";
import { AdminsApi } from "../../services/admins-api";

const PAGE_SIZE = 20;

/** The admins of the platform with search, editing, suspension and deletion. */
@Component({
  imports: [DatePipe],
  selector: "app-admins",
  styleUrl: "./admins.scss",
  templateUrl: "./admins.html",
})
export class Admins implements OnInit, OnDestroy {
  private readonly api = inject(AdminsApi);
  private readonly me = inject(Auth).user;

  readonly heading = input("Admins");

  readonly result = signal<Page<User> | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** The id of the admin whose status is being changed. */
  readonly saving = signal<string | null>(null);
  readonly search = signal("");
  /** The admin whose details are open. */
  readonly selected = signal<User | null>(null);
  readonly editing = signal(false);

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
          switchMap(() =>
            this.api
              .list({
                page: this.page,
                limit: PAGE_SIZE,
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

  open(admin: User, editing = false): void {
    this.selected.set(admin);
    this.editing.set(editing);
    this.error.set(null);
  }

  close(): void {
    this.selected.set(null);
    this.editing.set(false);
  }

  save(event: Event): void {
    event.preventDefault();
    const admin = this.selected();
    if (!admin || this.saving()) return;

    const form = new FormData(event.target as HTMLFormElement);
    const value = (name: string) => String(form.get(name) ?? "").trim();

    this.saving.set(admin.id);
    this.error.set(null);
    this.api
      .update(admin.id, {
        first_name: value("first_name"),
        last_name: value("last_name"),
        // Null clears a field; the API wants at least one of the two.
        email: value("email") || null,
        phone_number: value("phone_number") || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(null);
          this.close();
          this.reload.next();
        },
        error: (error: unknown) => {
          this.saving.set(null);
          this.error.set(apiErrorMessage(error));
        },
      });
  }

  remove(admin: User): void {
    if (this.saving()) return;
    const name = `${admin.first_name} ${admin.last_name}`;
    if (!confirm(`Delete ${name}? This cannot be undone.`)) return;

    this.saving.set(admin.id);
    this.error.set(null);
    this.api.remove(admin.id).subscribe({
      next: () => {
        this.saving.set(null);
        if (this.selected()?.id === admin.id) this.close();
        // Don't stay on a page that the deletion emptied.
        if (this.result()?.data.length === 1 && this.page > 1) this.page--;
        this.reload.next();
      },
      error: (error: unknown) => {
        this.saving.set(null);
        this.error.set(apiErrorMessage(error));
      },
    });
  }

  /** The API refuses to let admins suspend or delete themselves. */
  isSelf(user: User): boolean {
    return user.id === this.me()?.id;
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
