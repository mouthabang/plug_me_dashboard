import { Component, OnInit, inject, signal } from "@angular/core";
import { forkJoin } from "rxjs";
import { apiErrorMessage } from "../../services/api-error";
import { UsersApi } from "../../services/users-api";

@Component({
  imports: [],
  selector: "app-dashboard",
  styleUrl: "./dashboard.scss",
  templateUrl: "./dashboard.html",
})
export class Dashboard implements OnInit {
  private readonly users = inject(UsersApi);

  readonly totals = signal<{ label: string; total: number }[] | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    // Only the totals are used, so each page holds a single user.
    const only = { page: 1, limit: 1 };
    forkJoin([
      this.users.list(only),
      this.users.list({ ...only, role: "client" }),
      this.users.list({ ...only, role: "provider" }),
    ]).subscribe({
      next: ([all, clients, providers]) =>
        this.totals.set([
          { label: "Users", total: all.meta.total },
          { label: "Customers", total: clients.meta.total },
          { label: "Providers", total: providers.meta.total },
        ]),
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }
}
