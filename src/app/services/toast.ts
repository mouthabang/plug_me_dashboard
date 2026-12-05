import { Injectable, signal } from "@angular/core";

export interface Toast {
  id: string;
  type: "success" | "error" | "info" | "warning";
  message: string;
  duration?: number;
}

@Injectable({ providedIn: "root" })
export class ToastService {
  private toasts = signal<Toast[]>([]);
  readonly toasts$ = this.toasts.asReadonly();

  show(
    message: string,
    type: "success" | "error" | "info" | "warning" = "info",
    duration = 4000,
  ): void {
    const id = Date.now().toString();
    const toast: Toast = { id, message, type, duration };
    this.toasts.update((t) => [...t, toast]);
    console.log("Toast shown:", { message, type, duration, totalToasts: this.toasts().length });

    if (duration > 0) {
      setTimeout(() => this.remove(id), duration);
    }
  }

  remove(id: string): void {
    this.toasts.update((t) => t.filter((toast) => toast.id !== id));
  }

  success(message: string, duration?: number): void {
    this.show(message, "success", duration);
  }

  error(message: string, duration?: number): void {
    this.show(message, "error", duration);
  }

  info(message: string, duration?: number): void {
    this.show(message, "info", duration);
  }

  warning(message: string, duration?: number): void {
    this.show(message, "warning", duration);
  }
}
