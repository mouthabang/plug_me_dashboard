import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { Observable, catchError, forkJoin, map, of } from "rxjs";
import { Auth } from "../../services/auth";
import { CatalogApi } from "../../services/catalog-api";
import { RefundsApi } from "../../services/refunds-api";
import { ReportsApi } from "../../services/reports-api";
import { Avatar } from "../avatar/avatar";
import { LayoutService } from "../../services/layout.service";

/** Something admins have to act on, and how many. A null count couldn't be read. */
export interface AttentionItem {
  label: string;
  count: number | null;
  link: string;
}

@Component({
  selector: "app-nav-bar",
  imports: [Avatar, RouterLink],
  templateUrl: "./nav-bar.html",
  styleUrl: "./nav-bar.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "(window:resize)": "checkScreenSize()",
  },
})
export class NavBar implements OnInit {
  private layout = inject(LayoutService);
  private auth = inject(Auth);
  private router = inject(Router);
  private catalog = inject(CatalogApi);
  private reports = inject(ReportsApi);
  private refunds = inject(RefundsApi);

  readonly user = this.auth.user;

  readonly sidebarToggle = this.layout.sidebarToggle;
  readonly isMobile = signal(window.innerWidth < 1280);

  readonly notificationsOpen = signal(false);
  readonly userMenuOpen = signal(false);

  /** What needs an admin, from the API; null while loading. */
  readonly attention = signal<AttentionItem[] | null>(null);
  readonly attentionTotal = computed(() =>
    (this.attention() ?? []).reduce((sum, item) => sum + (item.count ?? 0), 0),
  );
  readonly attentionFailed = computed(() =>
    (this.attention() ?? []).some((item) => item.count === null),
  );

  ngOnInit(): void {
    this.loadAttention();
  }

  /** Counts each list on its own, so one that fails doesn't hide the others. */
  loadAttention(): void {
    const count = (counted: Observable<number>) =>
      counted.pipe(catchError(() => of(null)));
    forkJoin([
      count(this.catalog.providers(1, 1, "pending", true).pipe(map((page) => page.meta.total))),
      count(this.reports.list({ page: 1, limit: 1, status: "open" }).pipe(map((page) => page.meta.total))),
      count(this.refunds.list().pipe(map((due) => due.filter((fee) => !fee.refunded).length))),
    ]).subscribe(([providers, reports, refunds]) =>
      this.attention.set([
        { label: "Providers waiting for review", count: providers, link: "/providers" },
        { label: "Open problem reports", count: reports, link: "/reports" },
        { label: "Booking fees to send back", count: refunds, link: "/refunds" },
      ]),
    );
  }

  toggleSidebar() {
    this.layout.toggleSidebar();
  }

  toggleNotifications() {
    this.notificationsOpen.update((v) => !v);
    // Fresh counts each time it opens: other admins work too.
    if (this.notificationsOpen()) this.loadAttention();
    this.userMenuOpen.set(false);
  }

  toggleUserMenu() {
    this.userMenuOpen.update((v) => !v);
    this.notificationsOpen.set(false);
  }

  signOut() {
    this.auth.logout().subscribe({
      next: () => {
        void this.router.navigateByUrl("/");
      },
      error: () => {
        // Even if logout API fails, navigate to login
        void this.router.navigateByUrl("/");
      },
    });
  }

  checkScreenSize() {
    this.isMobile.set(window.innerWidth < 1280);
  }

  @HostListener("document:click", ["$event"])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;

    // If the click is inside a dropdown wrapper, let the button toggle handle it
    if (target.closest("[data-dropdown]")) {
      return;
    }

    this.notificationsOpen.set(false);
    this.userMenuOpen.set(false);
  }

  @HostListener("document:keydown.escape")
  onEscape() {
    this.notificationsOpen.set(false);
    this.userMenuOpen.set(false);
  }
}
