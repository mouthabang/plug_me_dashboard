import { Component, OnInit, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { forkJoin } from "rxjs";
import { AdminsApi } from "../../services/admins-api";
import { apiErrorMessage } from "../../services/api-error";
import { UsersApi } from "../../services/users-api";

@Component({
  imports: [RouterLink],
  selector: "app-dashboard",
  styleUrl: "./dashboard.scss",
  templateUrl: "./dashboard.html",
})
export class Dashboard implements OnInit {
  private readonly users = inject(UsersApi);
  private readonly admins = inject(AdminsApi);

  readonly totals = signal<{ label: string; total: number }[] | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    // Only the totals are used, so each page holds a single user.
    const only = { page: 1, limit: 1 };
    forkJoin([
      this.users.list(only),
      this.users.list({ ...only, role: "client" }),
      this.users.list({ ...only, role: "provider" }),
      this.admins.list(only),
    ]).subscribe({
      next: ([all, clients, providers, admins]) =>
        this.totals.set([
          { label: "Users", total: all.meta.total },
          { label: "Customers", total: clients.meta.total },
          { label: "Providers", total: providers.meta.total },
          { label: "Admins", total: admins.meta.total },
        ]),
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }
}
