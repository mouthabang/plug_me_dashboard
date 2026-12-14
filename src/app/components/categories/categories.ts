import { NgTemplateOutlet } from "@angular/common";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import { Observable, forkJoin } from "rxjs";
import { apiErrorMessage } from "../../services/api-error";
import { Category, OfferedService } from "../../services/api.models";
import { CatalogApi } from "../../services/catalog-api";
import { maloti } from "../../services/maloti";
import { ToastService } from "../../services/toast";

/** What the service form holds: a new service, or changes to one. */
interface ServiceForm {
  /** Null while adding. */
  id: string | null;
  name: string;
  description: string;
  price: string;
}

/** Categories and the services each one offers: add, edit, disable and enable. */
@Component({
  imports: [NgTemplateOutlet],
  selector: "app-categories",
  templateUrl: "./categories.html",
})
export class Categories implements OnInit {
  private readonly catalog = inject(CatalogApi);
  private readonly toast = inject(ToastService);

  readonly categories = signal<Category[] | null>(null);
  readonly services = signal<OfferedService[]>([]);
  readonly error = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);
  /** True while a request runs, so a second click can't send it twice. */
  readonly busy = signal(false);

  /** The category name being typed: for a new category (`id` null) or a rename. */
  readonly categoryForm = signal<{ id: string | null; name: string } | null>(null);
  readonly serviceForm = signal<ServiceForm | null>(null);
  readonly formError = signal<string | null>(null);

  readonly selected = computed(
    () => this.categories()?.find((c) => c.id === this.selectedId()) ?? null,
  );

  readonly selectedServices = computed(() =>
    this.services().filter((s) => s.category_id === this.selectedId()),
  );

  readonly price = maloti;

  ngOnInit(): void {
    forkJoin([this.catalog.categories(), this.catalog.services()]).subscribe({
      next: ([categories, services]) => {
        this.categories.set(categories);
        this.services.set(services);
        this.selectedId.set(categories.at(0)?.id ?? null);
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }

  select(id: string): void {
    this.selectedId.set(id);
    this.serviceForm.set(null);
    this.formError.set(null);
  }

  countOf(categoryId: string): { all: number; active: number } {
    const of = this.services().filter((s) => s.category_id === categoryId);
    return { all: of.length, active: of.filter((s) => s.is_active).length };
  }

  // Categories

  openCategoryForm(category: Category | null): void {
    this.serviceForm.set(null);
    this.formError.set(null);
    this.categoryForm.set({ id: category?.id ?? null, name: category?.name ?? "" });
  }

  saveCategory(event: Event): void {
    event.preventDefault();
    const form = this.categoryForm();
    if (!form || this.busy()) return;
    const name = form.name.trim();
    if (!name) {
      this.formError.set("Enter a name.");
      return;
    }

    const request = form.id
      ? this.catalog.updateCategory(form.id, { name })
      : this.catalog.addCategory(name);
    this.run(request, (category) => {
      this.upsertCategory(category);
      this.selectedId.set(category.id);
      this.categoryForm.set(null);
      this.toast.success(form.id ? `Renamed to ${category.name}.` : `Added ${category.name}.`);
    });
  }

  toggleCategory(category: Category): void {
    if (this.busy()) return;
    this.run(this.catalog.updateCategory(category.id, { is_active: !category.is_active }), (updated) => {
      this.upsertCategory(updated);
      this.toast.success(
        updated.is_active
          ? `${updated.name} is enabled again.`
          : `${updated.name} is disabled. Clients and providers no longer see it.`,
      );
    });
  }

  // Services

  openServiceForm(service: OfferedService | null): void {
    this.categoryForm.set(null);
    this.formError.set(null);
    this.serviceForm.set({
      id: service?.id ?? null,
      name: service?.name ?? "",
      description: service?.description ?? "",
      price: service ? String(service.price) : "",
    });
  }

  updateServiceForm(change: Partial<ServiceForm>): void {
    this.serviceForm.update((form) => form && { ...form, ...change });
  }

  saveService(event: Event): void {
    event.preventDefault();
    const form = this.serviceForm();
    const categoryId = this.selectedId();
    if (!form || !categoryId || this.busy()) return;

    const name = form.name.trim();
    const price = Number(form.price);
    if (!name) {
      this.formError.set("Enter a name.");
      return;
    }
    if (form.price.trim() === "" || !Number.isFinite(price) || price < 0) {
      this.formError.set("Enter a price of 0 or more.");
      return;
    }
    if (Math.round(price * 100) !== price * 100) {
      this.formError.set("A price can have at most two decimals.");
      return;
    }

    const description = form.description.trim() || null;
    const request = form.id
      ? this.catalog.updateService(form.id, { name, description, price })
      : this.catalog.addService({ category_id: categoryId, name, description, price });
    this.run(request, (service) => {
      this.upsertService(service);
      this.serviceForm.set(null);
      this.toast.success(form.id ? `Saved ${service.name}.` : `Added ${service.name}.`);
    });
  }

  toggleService(service: OfferedService): void {
    if (this.busy()) return;
    this.run(this.catalog.updateService(service.id, { is_active: !service.is_active }), (updated) => {
      this.upsertService(updated);
      this.toast.success(
        updated.is_active ? `${updated.name} is enabled again.` : `${updated.name} is disabled.`,
      );
    });
  }

  cancelForms(): void {
    this.categoryForm.set(null);
    this.serviceForm.set(null);
    this.formError.set(null);
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.busy.set(true);
    this.formError.set(null);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        done(value);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        const message = apiErrorMessage(error);
        // Shown beside an open form; as a toast otherwise.
        if (this.categoryForm() || this.serviceForm()) this.formError.set(message);
        else this.toast.error(message);
      },
    });
  }

  private upsertCategory(category: Category): void {
    this.categories.update((list) => {
      const rest = (list ?? []).filter((c) => c.id !== category.id);
      return [...rest, category].sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  private upsertService(service: OfferedService): void {
    this.services.update((list) =>
      [...list.filter((s) => s.id !== service.id), service].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );
  }
}
