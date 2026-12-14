import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { Page, Provider, ProviderDocument } from "../../services/api.models";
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
    created_at: "2026-12-14T10:00:00Z",
  };

  const catalog = {
    categories: vi.fn(() => of([])),
    services: vi.fn(() => of([])),
    providers: vi.fn(),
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
        { provide: UsersApi, useValue: { list: () => of(page([])) } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Providers);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("opens on the providers waiting for review, with their count", () => {
    expect(catalog.providers).toHaveBeenCalledWith(1, 10, "pending");
    expect(component.pendingCount()).toBe(1);
    expect(fixture.nativeElement.querySelector('[data-testid="pending-count"]')?.textContent).toContain("1");
  });

  it("lists every provider with the All filter", () => {
    component.setFilter("all");
    expect(catalog.providers).toHaveBeenLastCalledWith(1, 10, undefined);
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
    expect(catalog.providers).toHaveBeenCalledWith(1, 1, "pending");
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
});
