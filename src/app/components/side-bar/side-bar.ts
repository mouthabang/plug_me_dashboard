import { Component, HostListener, inject, signal } from "@angular/core";
import { LayoutService } from "../../services/layout.service";
import { NgClass } from "@angular/common";
import { RouterLink, RouterLinkActive } from "@angular/router";

@Component({
  imports: [NgClass, RouterLink, RouterLinkActive],
  selector: "app-side-bar",
  styleUrl: "./side-bar.scss",
  templateUrl: "./side-bar.html",
})
export class SideBar {
  layoutService = inject(LayoutService);
  readonly selected = signal("");
  readonly pages = [
    { path: "/dashboard", label: "Overview", icon: "M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" },
    { path: "/users", label: "Users", icon: "M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5z" },
    { path: "/admins", label: "Admins", icon: "M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3z" },
    { path: "/customers", label: "Customers", icon: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm7 0a3 3 0 100-6 3 3 0 000 6zM2 19c0-3 3.5-5 7-5s7 2 7 5v1H2v-1zm16 1h4v-1c0-2.3-2.400-4-5-4.400 1 1.100 1 2.800 1 5.400z" },
    // A wrench.
    { path: "/providers", label: "Providers", icon: "M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z" },
    // A triangle, a circle and a square: things sorted into kinds.
    { path: "/categories", label: "Categories", icon: "M12 2l-5.5 9h11L12 2zm0 3.84L13.93 9h-3.87L12 5.84zM17.5 13c-2.49 0-4.5 2.01-4.5 4.5s2.01 4.5 4.5 4.5 4.5-2.01 4.5-4.5-2.01-4.5-4.5-4.5zm0 7a2.5 2.5 0 010-5 2.5 2.5 0 010 5zM3 21.5h8v-8H3v8zm2-6h4v4H5v-4z" },
    // A flag.
    { path: "/reports", label: "Reports", icon: "M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6h-5.6z" },
    // A coin, for money to send back.
    { path: "/payments", label: "Payments", icon: "M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6zm2 2v2h14V8H5zm0 5v5h14v-5H5zm2 2h4v2H7v-2z" },
    { path: "/refunds", label: "Refunds", icon: "M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-1.1c-1.4-.3-2.6-1.2-2.7-2.7h2c.1.6.6 1.1 1.7 1.1 1 0 1.6-.5 1.6-1.2 0-.6-.4-1-1.8-1.3-2-.5-3.2-1.2-3.2-2.9 0-1.4 1.1-2.4 2.6-2.7V6h2v1.1c1.4.3 2.4 1.2 2.5 2.6h-2c-.1-.6-.5-1.1-1.5-1.1-.9 0-1.5.4-1.5 1.1 0 .6.4.9 1.8 1.3 2.1.5 3.3 1.3 3.3 2.9 0 1.5-1.1 2.5-2.7 2.8V17z" },
    { path: "/roles", label: "Roles", icon: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z" },
    { path: "/audit-logs", label: "Audit logs", icon: "M6 2h9l5 5v13a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 012-2zm8 1.5V8h4.5L14 3.5zM8 12v2h8v-2H8zm0 4v2h8v-2H8zm0-8v2h4V8H8z" },
    // Two sliders.
    { path: "/settings", label: "Settings", icon: "M4 7h8.2a3 3 0 005.6 0H20V5h-2.200a3 3 0 00-5.600 0H4v2zm11-2a1 1 0 110 2 1 1 0 010-2zM4 18h2.200a3 3 0 005.600 0H20v-2h-8.200a3 3 0 00-5.600 0H4v2zm5-2a1 1 0 110 2 1 1 0 010-2z" },
  ];
  sidebarToggle = this.layoutService.sidebarToggle;

  closeSidebar(): void {
    this.layoutService.closeSidebar();
  }

  onSidebarClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;

    if (window.innerWidth < 1280 && target.closest("a")) {
      this.closeSidebar();
    }
  }

  @HostListener("window:resize")
  onResize(): void {
    if (window.innerWidth < 1280 && this.sidebarToggle()) {
      this.closeSidebar();
    }
  }
}
