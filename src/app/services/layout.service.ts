import { Injectable, signal } from "@angular/core";

@Injectable({
  providedIn: "root",
})
export class LayoutService {
  /** Desktop rail collapse + mobile drawer open state */
  readonly sidebarToggle = signal(false);

  toggleSidebar(): void {
    this.sidebarToggle.update((v) => !v);
  }

  closeSidebar(): void {
    this.sidebarToggle.set(false);
  }

  openSidebar(): void {
    this.sidebarToggle.set(true);
  }
}
