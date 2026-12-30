import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { OfferedService, Page, Provider, ProviderDocument } from "../../services/api.models";
import { CatalogApi } from "../../services/catalog-api";
import { ToastService } from "../../services/toast";
import { UsersApi } from "../../services/users-api";
import { Providers } from "./providers";

describe("Providers", () => {
  let component: Providers;
  let fixture: ComponentFixture<Providers>;

  const provider = (changes: Partial<Provider> = {}): Provider => ({
    id: "p",
    user_id: "u",
    category_id: "c",
    experience_years: 4,
    verification_status: "pending",
    rejection_reason: null,
    reviewed_at: null,
    bio: null,
    service_radius_km: 15,
    subscription: { status: "none", renews_at: null, grace_ends_at: null, free_until: null, listed: false },
    rating: { count: 0, average: null, weighted: 4.3, top_rated: false },
    is_available: false,
    created_at: "2026-12-14T10:00:00Z",
    user: {
      id: "u",
      first_name: "Lineo",
      last_name: "Mokoena",
      email: null,
      phone_number: "+26658123456",
      profile_picture: null,
    },
    category: { id: "c", name: "Plumbing" },
    services: [{ id: "s1", name: "Leak repair" }],
    ...changes,
  });
  const page = (data: Provider[]): Page<Provider> => ({
    data,
    meta: { total: data.length, page: 1, limit: 10, last_page: 1 },
  });
  const idDocument: ProviderDocument = {
    id: "d1",
    kind: "id_document",
    content_type: "image/webp",
    size_bytes: 1000,
    check_result: 'name_not_found',
    created_at: "2026-12-14T10:00:00Z",
  };

  const service = (id: string, category_id: string, is_active = true): OfferedService => ({
    id,
    category_id,
    name: `Service ${id}`,
    description: null,
    is_active,
  });

  const catalog = {
    categories: vi.fn(() => of([])),
    services: vi.fn(() => of([] as OfferedService[])),
    providers: vi.fn(),
    setProviderCategory: vi.fn(),
    updateProviderServices: vi.fn(),
    providerDocuments: vi.fn(),
    providerDocumentFile: vi.fn(() => of(new Blob(["x"], { type: "image/webp" }))),
    decideVerification: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    catalog.providers.mockReturnValue(of(page([provider()])));
    catalog.providerDocuments.mockReturnValue(of([idDocument]));
    catalog.decideVerification.mockImplementation((_id: string, decision: { status: string }) =>
      of(provider({ verification_status: decision.status as Provider["verification_status"] })),
    );
    URL.createObjectURL ??= () => "blob:file";
    URL.revokeObjectURL ??= () => undefined;

    await TestBed.configureTestingModule({
      imports: [Providers],
      providers: [
        { provide: CatalogApi, useValue: catalog },
        {
          provide: UsersApi,
          useValue: { list: () => of(page([])), listProvidersWithoutRecords: () => of([]) },
        },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Providers);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("opens on the providers waiting for review, with their count", () => {
    expect(catalog.providers).toHaveBeenCalledWith(1, 10, { needs_review: true });
    expect(component.pendingCount()).toBe(1);
    expect(fixture.nativeElement.querySelector('[data-testid="pending-count"]')?.textContent).toContain("1");
  });

  it("lists every provider with the All filter", () => {
    component.setFilter("all");
    expect(catalog.providers).toHaveBeenLastCalledWith(1, 10, {});
  });

  it("keeps providers without an ID apart: there is nothing to review yet", () => {
    component.setFilter("no_id");
    expect(catalog.providers).toHaveBeenLastCalledWith(1, 10, {
      verification_status: "pending",
      has_id_document: false,
    });
  });

  it("has no verification field when creating a provider", () => {
    expect(Object.keys(component.createForm.controls)).not.toContain("verification_status");
  });

  it("shows the documents of the provider under review", () => {
    component.openReview(provider());
    fixture.detectChanges();

    expect(catalog.providerDocumentFile).toHaveBeenCalledWith("p", "d1");
    const image = fixture.nativeElement.querySelector('[role="dialog"] img') as HTMLImageElement;
    expect(image.src).toContain("blob:");
    expect(component.reviewHasId()).toBe(true);
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).toContain("We couldn't read the name");
  });

  it("can't approve without an ID", () => {
    catalog.providerDocuments.mockReturnValue(of([{ ...idDocument, kind: "trade_document" }]));
    component.openReview(provider());
    fixture.detectChanges();

    const approve = [...fixture.nativeElement.querySelectorAll('[role="dialog"] button')].find(
      (b: HTMLButtonElement) => b.textContent?.includes("Approve"),
    ) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
  });

  it("approves, then refreshes the list and the count", () => {
    component.openReview(provider());
    component.approve();

    expect(catalog.decideVerification).toHaveBeenCalledWith("p", { status: "verified" });
    expect(toast.success).toHaveBeenCalled();
    expect(component.reviewing()).toBeNull();
    expect(catalog.providers).toHaveBeenCalledWith(1, 1, { needs_review: true });
  });

  it("reviews the new documents of a verified provider, who is still found meanwhile", async () => {
    const verified = provider({ verification_status: "verified", reviewed_at: "2026-12-14T09:00:00Z" });
    catalog.providers.mockReturnValue(of(page([verified])));
    catalog.providerDocuments.mockReturnValue(
      of([
        idDocument,
        { ...idDocument, id: "d2", kind: "trade_document", created_at: "2026-12-14T08:00:00Z" },
      ]),
    );
    component.load(1);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="new-documents"]')).not.toBeNull();

    component.openReview(verified);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.querySelector('[data-testid="reviewing-new"]')).not.toBeNull();
    // Only the one that was sent since the last review.
    expect(dialog.querySelectorAll('[data-testid="new-document"]').length).toBe(1);
    const approve = [...dialog.querySelectorAll("button")].find((b) => b.textContent?.includes("Approve"));
    expect(approve?.disabled).toBe(false);

    component.approve();
    expect(toast.success).toHaveBeenCalledWith(
      "Lineo Mokoena's new documents are approved. We've texted them.",
    );
  });

  it("has nothing to approve of a verified provider without new documents", () => {
    component.openReview(provider({ verification_status: "verified", reviewed_at: "2026-12-15T09:00:00Z" }));
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.querySelector('[data-testid="reviewing-new"]')).toBeNull();
    const approve = [...dialog.querySelectorAll("button")].find((b) => b.textContent?.includes("Approve"));
    expect(approve?.disabled).toBe(true);
  });

  it("needs a reason of at least 5 characters to reject", () => {
    component.openReview(provider());
    component.reject(); // Shows the reason field.
    expect(component.rejecting()).toBe(true);

    component.reason.setValue("  no ");
    component.reject();
    expect(catalog.decideVerification).not.toHaveBeenCalled();

    component.reason.setValue("  The ID photo is blurry ");
    component.reject();
    expect(catalog.decideVerification).toHaveBeenCalledWith("p", {
      status: "rejected",
      reason: "The ID photo is blurry",
    });
  });
  it("shows each provider's subscription, with when it ends", async () => {
    const badges = () =>
      [...fixture.nativeElement.querySelectorAll('[data-testid="subscription"]')] as HTMLElement[];
    expect(badges().map((el) => el.textContent?.trim())).toEqual(["Not subscribed"]);

    catalog.providers.mockReturnValue(
      of(
        page([
          provider({
            id: "a",
            subscription: {
              status: "grace",
              renews_at: "2026-12-10T00:00:00Z",
              grace_ends_at: "2026-12-24T00:00:00Z",
              free_until: null,
              listed: true,
            },
          }),
          provider({
            id: "b",
            subscription: {
              status: "expired",
              renews_at: "2026-10-01T00:00:00Z",
              grace_ends_at: "2026-10-15T00:00:00Z",
              free_until: null,
              listed: false,
            },
          }),
        ]),
      ),
    );
    component.load(1);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(badges().map((el) => el.textContent?.trim())).toEqual(["Renewal due", "Subscription expired"]);
    expect(badges()[0].title).toContain("listed until 24 Dec 2026");
    expect(badges()[1].title).toContain("Not listed to clients");
  });

  it("marks who is listed by the free period, with its last day", () => {
    const free = provider({
      verification_status: "verified",
      subscription: { status: "free", renews_at: null, grace_ends_at: null, free_until: "2026-12-31", listed: true },
    });
    expect(component.subscription.free.label).toBe("Free period");
    expect(component.subscriptionTitle(free)).toMatch(/^Free until 31 Dec 2026\. Listed to clients/);
    expect(component.subscriptionTitle({ ...free, verification_status: "pending" })).toContain("Not listed until verified");
  });

  it("shows each provider's rating, and Top Rated only when they qualify (Spec 6.4)", async () => {
    const text = (id: string) =>
      [...fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`)].map((el) => (el as HTMLElement).textContent?.replace(/\s+/g, " ").trim());
    expect(text("provider-rating")).toEqual(["No ratings yet"]);
    expect(text("top-rated")).toEqual([]);

    catalog.providers.mockReturnValue(
      of(page([provider({ rating: { count: 17, average: 4.94, weighted: 4.7037, top_rated: true } })])),
    );
    component.load(1);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(text("provider-rating")).toEqual(["4.9★ from 17 ratings (weighted 4.70)"]);
    expect(text("top-rated")).toEqual(["Top Rated"]);
  });

  it("shows the services the provider offers, not every service of the category", async () => {
    catalog.providers.mockReturnValue(
      of(page([provider({ services: [{ id: "s2", name: "Geyser fitting" }] })])),
    );
    component.load(1);
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Geyser fitting");
    expect(text).not.toContain("Leak repair");
  });

  it("says when a provider offers no services", async () => {
    catalog.providers.mockReturnValue(of(page([provider({ services: [] })])));
    component.load(1);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain("no services yet");
  });

  it("opens the services dialog on the provider's own services, and only their category's", () => {
    catalog.services.mockReturnValue(
      of([service("s1", "c"), service("s3", "c"), service("s4", "c", false), service("x", "other")]),
    );
    component.ngOnInit();

    component.openEditServices(provider());

    expect([...component.currentProviderServices()]).toEqual(["s1"]);
    // Disabled s4 is left out: the provider doesn't have it.
    expect(component.editServiceChoices().map((s) => s.id)).toEqual(["s1", "s3"]);
  });

  it("keeps a disabled service the provider still has in the dialog", () => {
    catalog.services.mockReturnValue(of([service("s1", "c", false), service("s3", "c")]));
    component.ngOnInit();

    component.openEditServices(provider());

    expect(component.editServiceChoices().map((s) => s.id)).toEqual(["s1", "s3"]);
  });

  it("saves the picked services", () => {
    catalog.updateProviderServices.mockReturnValue(
      of(provider({ services: [{ id: "s3", name: "Service s3" }] })),
    );
    component.openEditServices(provider());
    component.toggleEditService("s1");
    component.toggleEditService("s3");
    component.saveEditServices();

    expect(catalog.updateProviderServices).toHaveBeenCalledWith("p", ["s3"]);
    expect(component.editingServices()).toBeNull();
    expect(component.result()?.data[0].services).toEqual([{ id: "s3", name: "Service s3" }]);
  });

  it("asks for the new services after a move to another category", () => {
    catalog.setProviderCategory.mockReturnValue(
      of(provider({ category_id: "c2", category: { id: "c2", name: "Electrical" }, services: [] })),
    );
    component.startEditing(provider());
    component.pick("c2");
    component.save(provider());

    expect(catalog.setProviderCategory).toHaveBeenCalledWith("p", "c2");
    expect(component.editingServices()).toEqual({ id: "c2", providerId: "p" });
    expect(component.currentProviderServices().size).toBe(0);
  });

  it("has no home location until one is picked", () => {
    component.openCreate();
    expect(component.createForm.controls.home_lat.value).toBeNull();
    expect(component.createForm.controls.home_lng.value).toBeNull();
    expect(component.createForm.controls.home_lat.valid).toBe(false);
  });
});
