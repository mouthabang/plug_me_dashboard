import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from "@angular/core";

/**
 * A round profile picture, or a generic user icon when there is none or it
 * fails to load. Size it with a class: `<app-avatar class="size-10" />`.
 */
@Component({
  selector: "app-avatar",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-gray-400 ring-1 ring-gray-200 select-none dark:bg-gray-800 dark:text-gray-500 dark:ring-gray-700",
  },
  template: `
    @if (url(); as url) {
      <img
        [src]="url"
        [alt]="alt()"
        class="size-full object-cover"
        decoding="async"
        (error)="failed.set(url)"
      />
    } @else {
      <svg class="size-3/5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-8 2.69-8 6v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1c0-3.31-3.58-6-8-6Z"
        />
      </svg>
    }
  `,
})
export class Avatar {
  readonly src = input<string | null | undefined>(null);
  readonly alt = input("");

  /** A URL that failed to load, so the icon shows instead of a broken image. */
  protected readonly failed = signal<string | null>(null);

  protected readonly url = computed(() => {
    const src = this.src()?.trim();
    return src && src !== this.failed() ? src : null;
  });
}
