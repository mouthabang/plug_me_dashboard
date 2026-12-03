import { Injectable, signal } from "@angular/core";

@Injectable({
  providedIn: "root",
})
export class LayoutService {
  /** Desktop rail collapse + mobile drawer open state */
  readonly sidebarToggle = signal(false);

  /** Mobile-only secondary menu (the ⋯ button) */
  readonly applicationMenuOpen = signal(false);

  toggleSidebar(): void {
    this.sidebarToggle.update((v) => !v);
  }

  closeSidebar(): void {
    this.sidebarToggle.set(false);
  }

  openSidebar(): void {
    this.sidebarToggle.set(true);
  }

  toggleApplicationMenu(): void {
    this.applicationMenuOpen.update((v) => !v);
  }

  closeApplicationMenu(): void {
    this.applicationMenuOpen.set(false);
  }
}
