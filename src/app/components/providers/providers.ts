import { CommonModule } from "@angular/common";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { forkJoin } from "rxjs";
import { apiErrorMessage } from "../../services/api-error";
import {
  Category,
  CreateProviderDto,
  OfferedService,
  Page,
  Provider,
  User,
  VerificationStatus,
} from "../../services/api.models";
import { CatalogApi } from "../../services/catalog-api";
import { ToastService } from "../../services/toast";
import { UsersApi } from "../../services/users-api";
import locationsData from "../../../assets/data/lesotho-locations.json";

interface LocationEntry {
  id: string;
  name: string;
  type: string;
  displayName: string;
  latitude?: number;
  longitude?: number;
}

const PAGE_SIZE = 10;
/** Services shown on a provider's row before "+N more". */
const SERVICES_SHOWN = 3;

const VERIFICATION: Record<VerificationStatus, { label: string; style: string }> = {
  pending: {
    label: "Pending",
    style: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
  },
  verified: {
    label: "Verified",
    style: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
  },
  rejected: {
    label: "Rejected",
    style: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
  },
};

/** Providers, and the category (and so the services) each works in. */
@Component({
  selector: "app-providers",
  templateUrl: "./providers.html",
  imports: [CommonModule, ReactiveFormsModule],
  standalone: true,
})
export class Providers implements OnInit {
  private readonly catalog = inject(CatalogApi);
  private readonly users = inject(UsersApi);
  private readonly toast = inject(ToastService);

  readonly result = signal<Page<Provider> | null>(null);
  readonly error = signal<string | null>(null);
  readonly page = signal(1);
  readonly categories = signal<Category[] | null>(null);
  readonly services = signal<OfferedService[] | null>(null);
  /** Provider accounts in total, with details or not. */
  readonly accounts = signal<number | null>(null);
  /** The provider whose category is being changed, and the category picked. */
  readonly editing = signal<{ id: string; categoryId: string } | null>(null);
  readonly saving = signal(false);
  /** Whether the create form is open. */
  readonly creating = signal(false);
  readonly creatingSaving = signal(false);
  readonly creatingError = signal<string | null>(null);
  readonly availableUsers = signal<User[] | null>(null);
  readonly selectedUserCategory = signal<string>("");
  readonly selectedServices = signal<Set<string>>(new Set());
  readonly editingServices = signal<{ id: string; providerId: string } | null>(null);
  readonly editingServicesSaving = signal(false);
  readonly editingServicesError = signal<string | null>(null);
  readonly currentProviderServices = signal<Set<string>>(new Set());

  readonly selectedCreateLocation = signal<LocationEntry | null>(null);
  readonly createLocationQuery = signal("");
  private readonly allLocations = (locationsData as LocationEntry[]).filter(
    (loc) => loc.latitude !== undefined && loc.longitude !== undefined,
  );
  readonly filteredCreateLocations = computed(() => {
    const query = this.createLocationQuery().trim().toLowerCase();
    if (query.length < 2) return [];
    return this.allLocations.filter((loc) =>
      loc.displayName.toLowerCase().includes(query) ||
      loc.name.toLowerCase().includes(query) ||
      loc.type.toLowerCase().includes(query)
    ).slice(0, 50);
  });

  readonly createForm = new FormGroup({
    user_id: new FormControl("", { nonNullable: true, validators: Validators.required }),
    category_id: new FormControl("", { nonNullable: true, validators: Validators.required }),
    experience_years: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0), Validators.max(80)],
    }),
    home_lat: new FormControl(-29.61, {
      nonNullable: true,
      validators: Validators.required,
    }),
    home_lng: new FormControl(28.26, {
      nonNullable: true,
      validators: Validators.required,
    }),
    verification_status: new FormControl<VerificationStatus | "">("pending", {
      nonNullable: true,
    }),
  });

  readonly verification = VERIFICATION;
  readonly servicesShown = SERVICES_SHOWN;

  /** Enabled services, by category: what a provider in it offers clients. */
  private readonly byCategory = computed(() => {
    const map = new Map<string, OfferedService[]>();
    for (const service of this.services() ?? []) {
      if (!service.is_active) continue;
      map.set(service.category_id, [...(map.get(service.category_id) ?? []), service]);
    }
    return map;
  });

  readonly withoutDetails = computed(() => {
    const accounts = this.accounts();
    const records = this.result()?.meta.total;
    return accounts === null || records === undefined ? 0 : Math.max(0, accounts - records);
  });

  ngOnInit(): void {
    forkJoin([this.catalog.categories(), this.catalog.services()]).subscribe({
      next: ([categories, services]) => {
        this.categories.set(categories);
        this.services.set(services);
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
    this.users.list({ page: 1, limit: 1, role: "provider" }).subscribe({
      next: (page) => this.accounts.set(page.meta.total),
      error: () => this.accounts.set(null),
    });
    this.load(1);
  }

  load(page: number): void {
    this.error.set(null);
    this.editing.set(null);
    this.catalog.providers(page, PAGE_SIZE).subscribe({
      next: (result) => {
        this.result.set(result);
        this.page.set(page);
      },
      error: (error: unknown) => this.error.set(apiErrorMessage(error)),
    });
  }

  servicesOf(categoryId: string): OfferedService[] {
    return this.byCategory().get(categoryId) ?? [];
  }

  /** Enabled categories, and the provider's own even if it was disabled since. */
  choicesFor(provider: Provider): Category[] {
    return (this.categories() ?? []).filter(
      (c) => c.is_active || c.id === provider.category_id,
    );
  }

  isDisabled(categoryId: string): boolean {
    return this.categories()?.find((c) => c.id === categoryId)?.is_active === false;
  }

  startEditing(provider: Provider): void {
    this.editing.set({ id: provider.id, categoryId: provider.category_id });
  }

  pick(categoryId: string): void {
    this.editing.update((editing) => editing && { ...editing, categoryId });
  }

  save(provider: Provider): void {
    const editing = this.editing();
    if (!editing || this.saving()) return;
    if (editing.categoryId === provider.category_id) {
      this.editing.set(null);
      return;
    }

    this.saving.set(true);
    this.catalog.setProviderCategory(provider.id, editing.categoryId).subscribe({
      next: (updated) => {
        this.result.update(
          (page) =>
            page && {
              ...page,
              data: page.data.map((p) => (p.id === updated.id ? updated : p)),
            },
        );
        this.editing.set(null);
        this.saving.set(false);
        this.toast.success(
          `${updated.user.first_name} ${updated.user.last_name} now works in ${updated.category.name}.`,
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorMessage(error));
      },
    });
  }

  initials(provider: Provider): string {
    const { first_name, last_name } = provider.user;
    return `${first_name.at(0) ?? ""}${last_name.at(0) ?? ""}`.toUpperCase();
  }

  openCreate(): void {
    this.creatingError.set(null);
    this.selectedCreateLocation.set(null);
    this.createLocationQuery.set("");
    this.selectedUserCategory.set("");
    this.selectedServices.set(new Set());
    this.availableUsers.set(null);
    this.createForm.reset({
      user_id: "",
      category_id: "",
      experience_years: 0,
      home_lat: -29.61,
      home_lng: 28.26,
      verification_status: "pending",
    });
    this.loadUsersWithoutProviders();
    this.creating.set(true);
  }

  cancelCreate(): void {
    this.creating.set(false);
    this.availableUsers.set(null);
  }

  private loadUsersWithoutProviders(): void {
    this.users.listProvidersWithoutRecords().subscribe({
      next: (users) => this.availableUsers.set(users),
      error: (error: unknown) => {
        this.availableUsers.set([]);
        this.creatingError.set(apiErrorMessage(error));
      },
    });
  }

  onCreateCategoryChange(categoryId: string): void {
    this.selectedUserCategory.set(categoryId);
    this.selectedServices.set(new Set()); // Reset services when category changes
    this.createForm.patchValue({ category_id: categoryId });
  }

  toggleCreateService(serviceId: string): void {
    const updated = new Set(this.selectedServices());
    if (updated.has(serviceId)) {
      updated.delete(serviceId);
    } else {
      updated.add(serviceId);
    }
    this.selectedServices.set(updated);
  }

  isCreateServiceSelected(serviceId: string): boolean {
    return this.selectedServices().has(serviceId);
  }

  onCreateLocationInput(query: string): void {
    this.selectedCreateLocation.set(null);
    this.createLocationQuery.set(query);
  }

  selectCreateLocation(loc: LocationEntry): void {
    this.selectedCreateLocation.set(loc);
    this.createLocationQuery.set("");
    this.createForm.patchValue({ home_lat: loc.latitude, home_lng: loc.longitude });
  }

  clearCreateLocation(): void {
    this.selectedCreateLocation.set(null);
    this.createLocationQuery.set("");
  }

  openEditServices(provider: Provider): void {
    // Fetch current services for this provider
    this.currentProviderServices.set(new Set()); // TODO: fetch from API if needed
    this.editingServices.set({ id: provider.category_id, providerId: provider.id });
    this.editingServicesError.set(null);
  }

  cancelEditServices(): void {
    this.editingServices.set(null);
    this.currentProviderServices.set(new Set());
  }

  toggleEditService(serviceId: string): void {
    const updated = new Set(this.currentProviderServices());
    if (updated.has(serviceId)) {
      updated.delete(serviceId);
    } else {
      updated.add(serviceId);
    }
    this.currentProviderServices.set(updated);
  }

  isEditServiceSelected(serviceId: string): boolean {
    return this.currentProviderServices().has(serviceId);
  }

  saveEditServices(): void {
    const editing = this.editingServices();
    if (!editing || this.editingServicesSaving()) return;

    if (this.currentProviderServices().size === 0) {
      this.editingServicesError.set('Select at least 1 service');
      return;
    }

    this.editingServicesSaving.set(true);
    this.editingServicesError.set(null);

    this.catalog.updateProviderServices(
      editing.providerId,
      Array.from(this.currentProviderServices()),
    ).subscribe({
      next: (updated) => {
        this.result.update(
          (page) =>
            page && {
              ...page,
              data: page.data.map((p) => (p.id === updated.id ? updated : p)),
            },
        );
        this.editingServices.set(null);
        this.editingServicesSaving.set(false);
        this.toast.success('Services updated successfully');
      },
      error: (error: unknown) => {
        this.editingServicesSaving.set(false);
        this.editingServicesError.set(apiErrorMessage(error));
      },
    });
  }

  createProvider(): void {
    if (this.createForm.invalid || this.creatingSaving()) return;

    if (this.selectedServices().size === 0) {
      this.creatingError.set('Select at least 1 service');
      return;
    }

    if (!this.selectedCreateLocation()) {
      this.creatingError.set('Select a home location');
      return;
    }

    this.creatingSaving.set(true);
    this.creatingError.set(null);

    const value = this.createForm.getRawValue();
    const dto: CreateProviderDto = {
      user_id: value.user_id,
      category_id: value.category_id,
      experience_years: value.experience_years,
      home_lat: value.home_lat,
      home_lng: value.home_lng,
      service_ids: Array.from(this.selectedServices()),
      verification_status: (value.verification_status as VerificationStatus) || undefined,
    };

    this.catalog.createProvider(dto).subscribe({
      next: (provider) => {
        this.creatingSaving.set(false);
        this.creating.set(false);
        this.load(this.page());
        this.toast.success(
          `Provider ${provider.user.first_name} ${provider.user.last_name} created.`,
        );
      },
      error: (error: unknown) => {
        this.creatingSaving.set(false);
        this.creatingError.set(apiErrorMessage(error));
      },
    });
  }
}
