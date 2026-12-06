import { DatePipe, JsonPipe } from "@angular/common";
import { Component, OnDestroy, OnInit, inject, signal } from "@angular/core";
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
import { AuditLog, Page } from "../../services/api.models";
import { AuditLogsApi } from "../../services/audit-logs-api";

const PAGE_SIZE = 25;

/** What each action the API records means, in words. */
export const ACTION_LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.logout": "Signed out",
  "users.create": "Created a user",
  "users.update": "Updated a user",
  "users.delete": "Deleted a user",
  "profile.update": "Updated their profile",
  "profile.password_change": "Changed their password",
  "profile.picture_update": "Changed their picture",
  "profile.picture_delete": "Removed their picture",
  "client_profiles.create": "Created a client profile",
  "client_profiles.update": "Updated a client profile",
  "client_profiles.delete": "Deleted a client profile",
  "role_permissions.grant": "Granted a permission",
  "role_permissions.revoke": "Revoked a permission",
};

/** A read-only history of what admins did on the portal. */
@Component({
  imports: [DatePipe, JsonPipe],
  selector: "app-audit-logs",
  templateUrl: "./audit-logs.html",
})
export class AuditLogs implements OnInit, OnDestroy {
  private readonly api = inject(AuditLogsApi);

  readonly actions = Object.entries(ACTION_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  readonly result = signal<Page<AuditLog> | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search = signal("");
  readonly action = signal("");
  /** "", "true" or "false". */
  readonly outcome = signal("");
  /** Dates as the date inputs give them: yyyy-mm-dd. */
  readonly from = signal("");
  readonly to = signal("");
  /** The id of the entry whose details are open. */
  readonly expanded = signal<string | null>(null);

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
                action: this.action(),
                succeeded:
                  this.outcome() === "" ? undefined : this.outcome() === "true",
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

  onFilter(
    filter: "action" | "outcome" | "from" | "to",
    event: Event,
  ): void {
    this[filter].set((event.target as HTMLInputElement).value);
    this.goTo(1);
  }

  hasFilters(): boolean {
    return !!(
      this.search() ||
      this.action() ||
      this.outcome() ||
      this.from() ||
      this.to()
    );
  }

  clearFilters(): void {
    this.search.set("");
    this.action.set("");
    this.outcome.set("");
    this.from.set("");
    this.to.set("");
    this.goTo(1);
  }

  goTo(page: number): void {
    this.page = page;
    this.expanded.set(null);
    this.reload.next();
  }

  toggle(log: AuditLog): void {
    this.expanded.update((id) => (id === log.id ? null : log.id));
  }

  label(log: AuditLog): string {
    return ACTION_LABELS[log.action] ?? log.action;
  }

  /** Who or what the action was on, when it was on a record. */
  target(log: AuditLog): string | null {
    const { type, id, name } = log.resource;
    if (!id || log.action.startsWith("profile.")) return null;
    if (name) return name;
    const kind = (type ?? "record").replace(/_/g, " ");
    return log.action.endsWith(".delete")
      ? `Deleted ${kind} (${id.slice(0, 8)})`
      : `${kind} ${id.slice(0, 8)}`;
  }

  /** The changes, in a line: `status: suspended`. */
  summary(log: AuditLog): string {
    if (log.action === "auth.login") {
      return log.details?.["method"] === "otp"
        ? "with a one-time code"
        : "with a password";
    }
    const body = log.details?.["body"];
    if (!body || typeof body !== "object") return "";
    return Object.entries(body as Record<string, unknown>)
      // Passwords and codes are never kept: nothing to show.
      .filter(([, value]) => value !== "[redacted]")
      .map(([key, value]) => `${key.replace(/_/g, " ")}: ${format(value)}`)
      .join(", ");
  }
}

function format(value: unknown): string {
  if (value === null) return "none";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** The local day's start and end, so that a day filter covers all of it. */
function startOfDay(date: string): string | undefined {
  return date ? new Date(`${date}T00:00:00`).toISOString() : undefined;
}

function endOfDay(date: string): string | undefined {
  return date ? new Date(`${date}T23:59:59.999`).toISOString() : undefined;
}
