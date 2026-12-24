import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { provideRouter } from "@angular/router";
import { Observable, of, throwError } from "rxjs";
import { Page, ProblemReport, Provider, RefundDue } from "../../services/api.models";
import { CatalogApi } from "../../services/catalog-api";
import { RefundsApi } from "../../services/refunds-api";
import { ReportsApi } from "../../services/reports-api";
import { NavBar } from "./nav-bar";

describe("NavBar", () => {
  let component: NavBar;
  let fixture: ComponentFixture<NavBar>;

  const total = <T,>(n: number): Page<T> => ({
    data: [],
    meta: { total: n, page: 1, limit: 1, last_page: Math.max(1, n) },
  });
  const fee = (refunded: boolean) => ({ id: String(Math.random()), refunded }) as RefundDue;

  const catalog = { providers: vi.fn<(...args: unknown[]) => Observable<Page<Provider>>>() };
  const reports = { list: vi.fn<(...args: unknown[]) => Observable<Page<ProblemReport>>>() };
  const refunds = { list: vi.fn<() => Observable<RefundDue[]>>() };

  const create = async () => {
    await TestBed.configureTestingModule({
      imports: [NavBar],
      providers: [
        provideRouter([]),
        provideHttpClientTesting(),
        { provide: CatalogApi, useValue: catalog },
        { provide: ReportsApi, useValue: reports },
        { provide: RefundsApi, useValue: refunds },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NavBar);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const open = () => {
    component.toggleNotifications();
    fixture.detectChanges();
    return fixture.nativeElement.textContent as string;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    catalog.providers.mockReturnValue(of(total<Provider>(2)));
    reports.list.mockReturnValue(of(total<ProblemReport>(1)));
    refunds.list.mockReturnValue(of([fee(false), fee(false), fee(false), fee(true)]));
  });

  it("counts what needs an admin from the API", async () => {
    await create();

    expect(catalog.providers).toHaveBeenCalledWith(1, 1, "pending", true);
    expect(reports.list).toHaveBeenCalledWith({ page: 1, limit: 1, status: "open" });
    expect(refunds.list).toHaveBeenCalled();
    expect(component.attention()?.map((item) => item.count)).toEqual([2, 1, 3]);
    expect(component.attentionTotal()).toBe(6);
    expect(fixture.nativeElement.querySelector('[data-testid="attention-badge"]')).not.toBeNull();

    const text = open();
    expect(text).toContain("Providers waiting for review");
    expect(text).toContain("Open problem reports");
    expect(text).toContain("Booking fees to send back");
  });

  it("shows no made-up notifications", async () => {
    await create();
    const text = open();

    for (const fake of ["Terry Franci", "Nganter", "requests permission", "min ago"]) {
      expect(text).not.toContain(fake);
    }
  });

  it("says when nothing needs attention, without a badge", async () => {
    catalog.providers.mockReturnValue(of(total<Provider>(0)));
    reports.list.mockReturnValue(of(total<ProblemReport>(0)));
    refunds.list.mockReturnValue(of([]));
    await create();

    expect(fixture.nativeElement.querySelector('[data-testid="attention-badge"]')).toBeNull();
    expect(open()).toContain("Nothing needs your attention.");
  });

  it("keeps the other counts when one fails, and says which failed", async () => {
    reports.list.mockReturnValue(throwError(() => new Error("offline")));
    await create();

    expect(component.attention()?.map((item) => item.count)).toEqual([2, null, 3]);
    const text = open();
    expect(text).toContain("Couldn't count Open problem reports.");
    expect(text).not.toContain("Nothing needs your attention.");
  });

  it("counts again each time it opens", async () => {
    await create();
    expect(catalog.providers).toHaveBeenCalledTimes(1);

    catalog.providers.mockReturnValue(of(total<Provider>(5)));
    open();

    expect(catalog.providers).toHaveBeenCalledTimes(2);
    expect(component.attention()?.[0].count).toBe(5);
  });
});
