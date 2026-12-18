import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { HttpErrorResponse } from "@angular/common/http";
import { AdminPayment, PaymentsPage } from "../../services/api.models";
import { PaymentsApi } from "../../services/payments-api";
import { Payments } from "./payments";

describe("Payments", () => {
  let component: Payments;
  let fixture: ComponentFixture<Payments>;

  const payment = (changes: Partial<AdminPayment> = {}): AdminPayment => ({
    id: "p1",
    purpose: "booking_fee",
    amount: 15,
    currency: "LSL",
    method: "mpesa",
    phone_number: "+26658000001",
    status: "paid",
    failure_reason: null,
    provider_reference: "TX-1",
    booking_ref: "PM-204187",
    user: { id: "u1", first_name: "Palesa", last_name: "Mokoena", phone_number: "+26658000001", role: "client" },
    refund_status: null,
    refunded_at: null,
    completed_at: "2026-12-18T08:00:00Z",
    created_at: "2026-12-18T08:00:00Z",
    ...changes,
  });
  const pageOf = (data: AdminPayment[], totals = { paid: 15, refunded: 0 }): PaymentsPage => ({
    data,
    meta: { total: data.length, page: 1, limit: 25, last_page: 1 },
    totals,
  });
  const api = { list: vi.fn() };

  const create = async () => {
    await TestBed.configureTestingModule({
      imports: [Payments],
      providers: [{ provide: PaymentsApi, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(Payments);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const text = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, " ") ?? "";

  beforeEach(() => {
    api.list.mockReset().mockReturnValue(of(pageOf([payment()])));
  });

  it("lists payments with the payer, booking, amount and totals from the API", async () => {
    await create();
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 25, q: "" }));
    expect(text()).toContain("Palesa Mokoena");
    expect(text()).toContain("PM-204187");
    expect(text()).toContain("M15.00");
    expect(text()).toContain("M-Pesa");
    expect(text()).toContain("TX-1");
    expect(text()).toContain("Paid");
  });

  it("asks again with each filter, from page 1", async () => {
    await create();
    component.onFilter("status", { target: { value: "refunded" } } as unknown as Event);
    component.onFilter("purpose", { target: { value: "subscription" } } as unknown as Event);
    component.onFilter("from", { target: { value: "2026-12-01" } } as unknown as Event);
    expect(api.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        page: 1,
        status: "refunded",
        purpose: "subscription",
        from: new Date("2026-12-01T00:00:00").toISOString(),
      }),
    );
    expect(component.hasFilters()).toBe(true);
    component.clearFilters();
    expect(api.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "", purpose: "", from: undefined }),
    );
  });

  it("shows a refund in progress or failed, not just 'Paid'", async () => {
    api.list.mockReturnValue(
      of(pageOf([payment({ refund_status: "pending" }), payment({ id: "p2", refund_status: "failed" })])),
    );
    await create();
    expect(text()).toContain("Refund sending");
    expect(text()).toContain("Refund failed");
  });

  it("says when there are no payments, and when the API fails", async () => {
    api.list.mockReturnValue(of(pageOf([], { paid: 0, refunded: 0 })));
    await create();
    expect(text()).toContain("No payments yet.");

    api.list.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: "Database down" } })),
    );
    component.goTo(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });
});
