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
    { path: "/customers", label: "Customers", icon: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm7 0a3 3 0 100-6 3 3 0 000 6zM2 19c0-3 3.5-5 7-5s7 2 7 5v1H2v-1zm16 1h4v-1c0-2.3-2.400-4-5-4.400 1 1.100 1 2.800 1 5.400z" },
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
