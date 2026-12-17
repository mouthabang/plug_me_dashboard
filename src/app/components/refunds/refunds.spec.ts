import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { RefundDue } from "../../services/api.models";
import { RefundsApi } from "../../services/refunds-api";
import { ToastService } from "../../services/toast";
import { Refunds } from "./refunds";

const fee: RefundDue = {
  id: "p1",
  booking_ref: "PM-2041",
  booking_status: "expired",
  client_name: "Lineo Mokoena",
  amount: 15,
  method: "mpesa",
  phone_number: "+26658123456",
  provider_reference: "MP-99",
  paid_at: "2026-12-17T08:00:00Z",
  refunded: false,
};

describe("Refunds", () => {
  const api = { list: vi.fn(), markRefunded: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn() };
  let fixture: ComponentFixture<Refunds>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? "";
  const click = async (label: string) => {
    const button = [...fixture.nativeElement.querySelectorAll("button")].find(
      (b: HTMLButtonElement) => b.textContent?.trim() === label,
    ) as HTMLButtonElement;
    button.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.list.mockReturnValue(of([fee]));
    TestBed.configureTestingModule({
      imports: [Refunds],
      providers: [
        { provide: RefundsApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(Refunds);
    await fixture.whenStable();
  });

  it("lists the fees with the number to send them to", () => {
    expect(api.list).toHaveBeenCalled();
    expect(text()).toContain("PM-2041");
    expect(text()).toContain("M15 · M-Pesa");
    expect(text()).toContain("No answer from the provider");
    expect(
      fixture.nativeElement.querySelector('a[href="tel:+26658123456"]'),
    ).toBeTruthy();
  });

  it("marks a fee only after a confirmation, then reloads", async () => {
    api.markRefunded.mockReturnValue(of({ ...fee, refunded: true }));
    await click("Mark as sent");
    expect(api.markRefunded).not.toHaveBeenCalled();

    api.list.mockReturnValue(of([]));
    await click("Yes, I sent it");
    expect(api.markRefunded).toHaveBeenCalledWith("p1");
    expect(toast.success).toHaveBeenCalledWith("M15 for PM-2041 marked as sent back");
    expect(text()).toContain("Nothing is waiting");
  });

  it("shows the reason and reloads when a mark fails", async () => {
    api.markRefunded.mockReturnValue(
      throwError(() => ({ error: { message: "There is no refund due on this payment" } })),
    );
    await click("Mark as sent");
    await click("Yes, I sent it");
    expect(toast.error).toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it("says why the list could not load", async () => {
    api.list.mockReturnValue(throwError(() => new Error("down")));
    fixture = TestBed.createComponent(Refunds);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(text()).toContain("Something went wrong");
  });
});
