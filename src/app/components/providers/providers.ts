import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit, computed, inject, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { forkJoin, of } from "rxjs";
import { catchError, debounceTime, distinctUntilChanged, map, switchMap } from "rxjs/operators";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import { apiErrorMessage } from "../../services/api-error";
import {
  Category,
  CreateProviderDto,
  OfferedService,
  Page,
  Provider,
  ProviderDocument,
  User,
  VerificationStatus,
} from "../../services/api.models";
import { CatalogApi, ProvidersFilter } from "../../services/catalog-api";
import { ToastService } from "../../services/toast";
import { UsersApi } from "../../services/users-api";
import { LesothoLocation, LocationsApi } from "../../services/locations-api";

/** A place to pick as a provider's home: only places with coordinates. */
type LocationEntry = LesothoLocation & { latitude: number; longitude: number };

const PAGE_SIZE = 10;
/** Services shown on a provider's row before "+N more". */
const SERVICES_SHOWN = 3;

/** The M50 yearly listing fee (Spec 8), as a badge. */
const SUBSCRIPTION: Record<Provider["subscription"]["status"], { label: string; style: string }> = {
  none: {
    label: "Not subscribed",
    style: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300",
  },
  free: {
    label: "Free period",
    style: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
  },
  active: {
    label: "Subscribed",
    style: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
  },
  grace: {
    label: "Renewal due",
    style: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
  },
  expired: {
    label: "Subscription expired",
    style: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
  },
};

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

/**
 * Which providers the list shows. First those waiting for a review: pending with their ID
 * sent, or verified with new documents. Those who haven't sent their ID are pending too,
 * but there is nothing to review yet.
 */
export type ProviderFilter = VerificationStatus | "no_id" | "all";

const FILTERS: { value: ProviderFilter; label: string }[] = [
  { value: "pending", label: "Pending review" },
  { value: "no_id", label: "No ID yet" },
  { value: "rejected", label: "Rejected" },
  { value: "verified", label: "Verified" },
  { value: "all", label: "All" },
];

/** What each filter asks the API for. */
const QUERY: Record<ProviderFilter, ProvidersFilter> = {
  pending: { needs_review: true },
  no_id: { verification_status: "pending", has_id_document: false },
  rejected: { verification_status: "rejected" },
  verified: { verification_status: "verified" },
  all: {},
};

const DOCUMENT_LABELS: Record<ProviderDocument["kind"], string> = {
  id_document: "ID or passport",
  trade_document: "Trade certificate",
};

/** A document under review, with its file once fetched. */
export interface ReviewDocument extends ProviderDocument {
  /** A blob URL of the file, fetched with the admin's token; null until loaded. */
  url: string | null;
  failed: boolean;
}

/** Reasons a rejection needs, as the API checks them. */
export const REASON_MIN = 5;
export const REASON_MAX = 500;

/** Providers, the category (and so the services) each works in, and their verification. */
@Component({
  selector: "app-providers",
  templateUrl: "./providers.html",
  imports: [CommonModule, ReactiveFormsModule],
  standalone: true,
})
export class Providers implements OnInit, OnDestroy {
  private readonly catalog = inject(CatalogApi);
  private readonly users = inject(UsersApi);
  private readonly toast = inject(ToastService);
  private readonly locations = inject(LocationsApi);

  readonly result = signal<Page<Provider> | null>(null);
  readonly filters = FILTERS;
  readonly filter = signal<ProviderFilter>("pending");
  /** Providers waiting for a review, for the badge. */
  readonly pendingCount = signal<number | null>(null);

  /** The provider being reviewed, their documents, and the decision being made. */
  readonly reviewing = signal<Provider | null>(null);
  readonly reviewDocuments = signal<ReviewDocument[] | null>(null);
  readonly reviewError = signal<string | null>(null);
  readonly rejecting = signal(false);
  readonly deciding = signal(false);
  readonly reason = new FormControl("", {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(REASON_MIN), Validators.maxLength(REASON_MAX)],
  });
  readonly reasonMax = REASON_MAX;
  private returnFocus: HTMLElement | null = null;
  readonly documentLabels = DOCUMENT_LABELS;
  readonly reviewHasId = computed(
    () => this.reviewDocuments()?.some((d) => d.kind === "id_document") ?? false,
  );
  /** The provider under review is verified, and sent documents since the last review. */
  readonly reviewingNew = computed(() => {
    const provider = this.reviewing();
    return (
      provider?.verification_status === "verified" &&
      (this.reviewDocuments() ?? []).some((document) => this.isNew(document, provider))
    );
  });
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
  /** The provider whose services are being picked, and their category. */
  readonly editingServices = signal<{ id: string; providerId: string } | null>(null);
  readonly editingServicesSaving = signal(false);
  readonly editingServicesError = signal<string | null>(null);
  readonly currentProviderServices = signal<Set<string>>(new Set());

  readonly selectedCreateLocation = signal<LocationEntry | null>(null);
  readonly createLocationQuery = signal("");
  /** The search failed: the list is empty for that reason, not for no matches. */
  readonly createLocationSearchFailed = signal(false);
  /** Places from `GET locations` for the typed text, asked once typing pauses. */
  readonly filteredCreateLocations = toSignal(
    toObservable(this.createLocationQuery).pipe(
      map((query) => query.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((query) => {
        this.createLocationSearchFailed.set(false);
        if (query.length < 2) return of([] as LocationEntry[]);
        return this.locations.search(query).pipe(
          map((found) =>
            found.filter(
              (loc): loc is LocationEntry => loc.latitude !== null && loc.longitude !== null,
            ),
          ),
          catchError(() => {
            this.createLocationSearchFailed.set(true);
            return of([] as LocationEntry[]);
          }),
        );
      }),
    ),
    { initialValue: [] as LocationEntry[] },
  );

  readonly createForm = new FormGroup({
    user_id: new FormControl("", { nonNullable: true, validators: Validators.required }),
    category_id: new FormControl("", { nonNullable: true, validators: Validators.required }),
    experience_years: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0), Validators.max(100)],
    }),
    // Set by picking a home location: there is no default place.
    home_lat: new FormControl<number | null>(null, Validators.required),
    home_lng: new FormControl<number | null>(null, Validators.required),
  });

  readonly verification = VERIFICATION;
  readonly subscription = SUBSCRIPTION;

  /** When the subscription year ends, and whether clients can find the provider. */
  subscriptionTitle(provider: Provider): string {
    const { status, renews_at, grace_ends_at, free_until, listed } = provider.subscription;
    const day = (iso: string | null) =>
      iso ? new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "";
    const shown = listed ? "Listed to clients" : "Not listed to clients";
    switch (status) {
      case "none":
        return `Never paid the M50 subscription. ${shown}.`;
      case "free":
        // Free or not, only verified providers are listed.
        return `Free until ${day(free_until)}. ${provider.verification_status === "verified" ? shown : "Not listed until verified"}.`;
      case "active":
        return `Paid until ${day(renews_at)}. ${shown}.`;
      case "grace":
        return `The year ended ${day(renews_at)}; listed until ${day(grace_ends_at)} unless renewed.`;
      default:
        return `Ended ${day(renews_at)}. ${shown}.`;
    }
  }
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

  /**
   * What the services dialog offers: the enabled services of the provider's category,
   * and any disabled one they still have, so that saving never drops it unseen.
   */
  readonly editServiceChoices = computed(() => {
    const edit = this.editingServices();
    if (!edit) return [];
    const current = this.currentProviderServices();
    return (this.services() ?? []).filter(
      (s) => s.category_id === edit.id && (s.is_active || current.has(s.id)),
    );
  });

  /** Only meaningful on the unfiltered list, which counts every record. */
  readonly withoutDetails = computed(() => {
    const accounts = this.accounts();
    const records = this.filter() === "all" ? this.result()?.meta.total : undefined;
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
    this.countPending();
  }

  ngOnDestroy(): void {
    this.revokeFiles();
  }

  setFilter(filter: ProviderFilter): void {
    if (filter === this.filter()) return;
    this.filter.set(filter);
    this.result.set(null);
    this.load(1);
  }

  private countPending(): void {
    this.catalog.providers(1, 1, QUERY.pending).subscribe({
      next: (page) => this.pendingCount.set(page.meta.total),
      error: () => this.pendingCount.set(null),
    });
  }

  load(page: number): void {
    this.error.set(null);
    this.editing.set(null);
    this.catalog.providers(page, PAGE_SIZE, QUERY[this.filter()]).subscribe({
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
        // The API drops the services of the old category: pick the new ones next.
        this.toast.success(
          `${updated.user.first_name} ${updated.user.last_name} now works in ${updated.category.name}. Pick the services they offer.`,
        );
        this.openEditServices(updated);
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
      home_lat: null,
      home_lng: null,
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
    this.createForm.patchValue({ home_lat: null, home_lng: null });
  }

  /** Opens the services dialog with the services the provider offers now. */
  openEditServices(provider: Provider): void {
    this.currentProviderServices.set(new Set(provider.services.map((s) => s.id)));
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
      // Required, so set once the form is valid.
      home_lat: value.home_lat!,
      home_lng: value.home_lng!,
      service_ids: Array.from(this.selectedServices()),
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

  /** Opens the review of a provider, and fetches their documents' files. */
  openReview(provider: Provider): void {
    this.revokeFiles();
    this.reviewing.set(provider);
    this.reviewDocuments.set(null);
    this.reviewError.set(null);
    this.rejecting.set(false);
    this.reason.reset("");
    this.returnFocus = document.activeElement as HTMLElement | null;
    // Into the dialog once it's drawn, for keyboard and screen reader users.
    setTimeout(() => document.getElementById("review-close")?.focus());

    this.catalog.providerDocuments(provider.id).subscribe({
      next: (documents) => {
        this.reviewDocuments.set(documents.map((d) => ({ ...d, url: null, failed: false })));
        for (const document of documents) this.fetchFile(provider.id, document.id);
      },
      error: (error: unknown) => {
        this.reviewDocuments.set([]);
        this.reviewError.set(apiErrorMessage(error));
      },
    });
  }

  private fetchFile(providerId: string, documentId: string): void {
    this.catalog
      .providerDocumentFile(providerId, documentId)
      .pipe(catchError(() => of(null)))
      .subscribe((blob) => {
        // The review may have been closed or moved on meanwhile.
        if (this.reviewing()?.id !== providerId) return;
        const url = blob ? URL.createObjectURL(blob) : null;
        this.reviewDocuments.update(
          (documents) =>
            documents?.map((d) => (d.id === documentId ? { ...d, url, failed: !blob } : d)) ?? null,
        );
      });
  }

  /** Sent since an admin last approved or rejected the provider. */
  isNew(document: ProviderDocument, provider: Provider): boolean {
    return (
      provider.reviewed_at !== null &&
      Date.parse(document.created_at) > Date.parse(provider.reviewed_at)
    );
  }

  /** Verified, and on the list of those waiting: because of documents sent since. */
  hasNewDocuments(provider: Provider): boolean {
    return provider.verification_status === "verified" && this.filter() === "pending";
  }

  /** PDFs open in a new tab; the blob URL works there as it's the same origin. */
  openFile(document: ReviewDocument): void {
    if (document.url) window.open(document.url, "_blank", "noopener");
  }

  closeReview(): void {
    if (this.deciding()) return;
    this.revokeFiles();
    this.reviewing.set(null);
    this.reviewDocuments.set(null);
    this.returnFocus?.focus();
    this.returnFocus = null;
  }

  approve(): void {
    this.decide({ status: "verified" });
  }

  reject(): void {
    if (!this.rejecting()) {
      this.rejecting.set(true);
      return;
    }
    this.reason.setValue(this.reason.value.trim());
    if (this.reason.invalid) {
      this.reason.markAsTouched();
      return;
    }
    this.decide({ status: "rejected", reason: this.reason.value });
  }

  private decide(decision: { status: "verified" } | { status: "rejected"; reason: string }): void {
    const provider = this.reviewing();
    if (!provider || this.deciding()) return;

    const wasVerified = provider.verification_status === "verified";
    this.deciding.set(true);
    this.reviewError.set(null);
    this.catalog.decideVerification(provider.id, decision).subscribe({
      next: (updated) => {
        this.deciding.set(false);
        const name = `${updated.user.first_name} ${updated.user.last_name}`;
        this.toast.success(
          decision.status === "verified"
            ? `${name}${wasVerified ? "'s new documents are approved" : " is verified"}. We've texted them.`
            : `${name}'s documents were rejected. We've texted them the reason.`,
        );
        this.closeReview();
        this.load(this.page());
        this.countPending();
      },
      error: (error: unknown) => {
        this.deciding.set(false);
        this.reviewError.set(apiErrorMessage(error));
      },
    });
  }

  private revokeFiles(): void {
    for (const document of this.reviewDocuments() ?? []) {
      if (document.url) URL.revokeObjectURL(document.url);
    }
  }
}
