import { Component, OnInit, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { forkJoin } from "rxjs";
import { AdminsApi } from "../../services/admins-api";
import { apiErrorMessage } from "../../services/api-error";
import { RoleName, User } from "../../services/api.models";
import { Auth } from "../../services/auth";
import { UsersApi } from "../../services/users-api";

/** Categorical slots 1-3, each with its dark-surface step, validated for colour-vision deficiency. */
const ROLE_COLORS: Record<RoleName, string> = {
  client: "bg-[#257de0] dark:bg-[#338ced]",
  provider: "bg-[#f47230] dark:bg-[#e76624]",
  admin: "bg-[#00b894] dark:bg-[#00a888]",
};

interface RoleTotal {
  role: RoleName;
  label: string;
  total: number;
  /** Percent of all accounts. */
  share: number;
  color: string;
  link: string;
}

@Component({
  imports: [RouterLink],
  selector: "app-dashboard",
  styleUrl: "./dashboard.scss",
  templateUrl: "./dashboard.html",
})
export class Dashboard implements OnInit {
  private readonly users = inject(UsersApi);
  private readonly admins = inject(AdminsApi);
  private readonly auth = inject(Auth);

  readonly firstName = computed(() => this.auth.user()?.first_name ?? "");
  readonly greeting = greetingFor(new Date());
  readonly today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  readonly totalAccounts = signal<number | null>(null);
  readonly roles = signal<RoleTotal[] | null>(null);
  readonly recent = signal<User[] | null>(null);
  readonly error = signal<string | null>(null);

  readonly roleColors = ROLE_COLORS;
  readonly roleLabels: Record<RoleName, string> = {
    client: "Customer",
    provider: "Provider",
    admin: "Admin",
  };

  ngOnInit(): void {
    // The newest accounts come first, and each page carries the total.
    const only = { page: 1, limit: 1 };
    forkJoin([
      this.users.list({ page: 1, limit: 5 }),
      this.users.list({ ...only, role: "client" }),
      this.users.list({ ...only, role: "provider" }),
      this.admins.list(only),
    ]).subscribe({
      next: ([all, clients, providers, admins]) => {
        const total = all.meta.total;
        const share = (n: number) => (total ? Math.round((n / total) * 100) : 0);
        const role = (role: RoleName, label: string, n: number, link: string) => ({
          role,
          label,
          total: n,
          share: share(n),
          color: ROLE_COLORS[role],
          link,
        });

        this.totalAccounts.set(total);
        this.recent.set(all.data);
        this.roles.set([
          role("client", "Customers", clients.meta.total, "/customers"),
          role("provider", "Providers", providers.meta.total, "/users"),
          role("admin", "Admins", admins.meta.total, "/admins"),
        ]);
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }

  /** What the mix bar says to screen readers, and on hover. */
  mixSummary(roles: RoleTotal[]): string {
    return roles.map((r) => `${r.label}: ${r.total} (${r.share}%)`).join(", ");
  }

  initials(user: User): string {
    return `${user.first_name.at(0) ?? ""}${user.last_name.at(0) ?? ""}`.toUpperCase();
  }

  joined(createdAt: string): string {
    return timeAgo(new Date(createdAt), new Date());
  }
}

function greetingFor(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

function timeAgo(then: Date, now: Date): string {
  const seconds = (then.getTime() - now.getTime()) / 1000;
  const format = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return "just now";
}
