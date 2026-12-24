import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { RefundDue } from "../../services/api.models";
import { RefundsApi } from "../../services/refunds-api";
import { ToastService } from "../../services/toast";
import { Refunds } from "./refunds";

const fee: RefundDue = {
  id: "p1",
  purpose: "booking_fee",
  booking_ref: "PM-2041",
  booking_status: "expired",
  payer_name: "Lineo Mokoena",
  amount: 15,
  method: "mpesa",
  phone_number: "+26658123456",
  provider_reference: "MP-99",
  paid_at: "2026-12-17T08:00:00Z",
  refunded: false,
  refund_status: null,
  refund_failure_reason: null,
  refund_requested_at: null,
};

describe("Refunds", () => {
  const api = { list: vi.fn(), send: vi.fn(), markRefunded: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn() };
  let fixture: ComponentFixture<Refunds>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? "";
  const buttons = () =>
    [...fixture.nativeElement.querySelectorAll("button")] as HTMLButtonElement[];
  const button = (label: string) => buttons().find((b) => b.textContent?.trim() === label);
  const click = async (label: string) => {
    const found = button(label);
    expect(found, `button "${label}"`).toBeTruthy();
    found!.click();
    await fixture.whenStable();
  };
  /** Shows a single fee in the given state. */
  const show = async (row: RefundDue) => {
    api.list.mockReturnValue(of([row]));
    fixture = TestBed.createComponent(Refunds);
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

  it("moves keyboard focus to the confirmation's yes button", async () => {
    document.body.appendChild(fixture.nativeElement);
    await click("Send refund");
    expect(document.activeElement?.textContent?.trim()).toBe("Yes, send it");
    await click("Cancel");
    await click("Mark as sent by hand");
    expect(document.activeElement?.textContent?.trim()).toBe("Yes, I sent it");
    fixture.nativeElement.remove();
  });

  it("sends a fee through the gateway only after a confirmation, then reloads", async () => {
    api.send.mockReturnValue(of({ ...fee, refund_status: "pending" }));
    await click("Send refund");
    expect(api.send).not.toHaveBeenCalled();
    expect(text()).toContain("Send M15.00 back to +26658123456 by M-Pesa?");

    api.list.mockReturnValue(of([]));
    await click("Yes, send it");
    expect(api.send).toHaveBeenCalledWith("p1");
    expect(api.markRefunded).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(
      "M15.00 for PM-2041 is on its way to +26658123456",
    );
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(text()).toContain("Nothing is waiting");
  });

  it("names EcoCash in the confirmation for EcoCash fees", async () => {
    await show({ ...fee, method: "ecocash" });
    await click("Send refund");
    expect(text()).toContain("Send M15.00 back to +26658123456 by EcoCash?");
  });

  it("does not send when the confirmation is cancelled", async () => {
    await click("Send refund");
    await click("Cancel");
    expect(api.send).not.toHaveBeenCalled();
    expect(button("Send refund")).toBeTruthy();
  });

  it("says why when the gateway refuses the refund", async () => {
    api.send.mockReturnValue(
      of({
        ...fee,
        refund_status: "failed",
        refund_failure_reason: "This number is not registered for Mobile Money.",
      }),
    );
    await click("Send refund");
    await click("Yes, send it");
    expect(toast.error).toHaveBeenCalledWith("This number is not registered for Mobile Money.");
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it("shows the reason and reloads when a send fails", async () => {
    api.send.mockReturnValue(
      throwError(() => ({ error: { message: "A refund is already being sent" } })),
    );
    await click("Send refund");
    await click("Yes, send it");
    expect(toast.error).toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it("shows a pending refund as sending, with no send button", async () => {
    await show({
      ...fee,
      refund_status: "pending",
      refund_requested_at: "2026-12-18T09:30:00Z",
    });
    expect(text()).toContain("Sending…");
    expect(text()).toContain("Requested");
    expect(fixture.nativeElement.querySelector('time[datetime="2026-12-18T09:30:00Z"]')).toBeTruthy();
    expect(button("Send refund")).toBeUndefined();
    expect(button("Try again")).toBeUndefined();
    expect(button("Mark as sent by hand")).toBeTruthy();
  });

  it("shows why a refund failed and lets the admin try again", async () => {
    await show({
      ...fee,
      refund_status: "failed",
      refund_failure_reason: "No answer from the payment gateway. Check the gateway before trying again.",
      refund_requested_at: "2026-12-18T09:30:00Z",
    });
    expect(text()).toContain(
      "Failed: No answer from the payment gateway. Check the gateway before trying again.",
    );
    expect(button("Send refund")).toBeUndefined();

    api.send.mockReturnValue(of({ ...fee, refund_status: "pending" }));
    await click("Try again");
    expect(api.send).not.toHaveBeenCalled();
    expect(text()).toContain("Send M15.00 back to +26658123456 by M-Pesa?");
    await click("Yes, send it");
    expect(api.send).toHaveBeenCalledWith("p1");
  });

  it("disables the buttons while a request is in flight", async () => {
    const reply = new Subject<RefundDue>();
    api.send.mockReturnValue(reply);
    await show(fee);
    api.list.mockReturnValue(of([fee, { ...fee, id: "p2", booking_ref: "PM-2042" }]));
    fixture.componentInstance.load();
    await fixture.whenStable();

    const sendButtons = buttons().filter((b) => b.textContent?.trim() === "Send refund");
    sendButtons[0].click();
    await fixture.whenStable();
    await click("Yes, send it");
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(button("Sending…")).toBeTruthy();
    expect(buttons().every((b) => b.disabled)).toBe(true);

    // A second click on the in-flight button sends nothing more.
    button("Sending…")!.click();
    fixture.componentInstance.send(fee);
    expect(api.send).toHaveBeenCalledTimes(1);

    reply.next({ ...fee, refund_status: "pending" });
    reply.complete();
    await fixture.whenStable();
    expect(buttons().some((b) => b.disabled)).toBe(false);
  });

  it("marks a fee as sent by hand only after a confirmation, then reloads", async () => {
    api.markRefunded.mockReturnValue(of({ ...fee, refunded: true }));
    await click("Mark as sent by hand");
    expect(api.markRefunded).not.toHaveBeenCalled();

    api.list.mockReturnValue(of([]));
    await click("Yes, I sent it");
    expect(api.markRefunded).toHaveBeenCalledWith("p1");
    expect(toast.success).toHaveBeenCalledWith("M15.00 for PM-2041 marked as sent back");
    expect(text()).toContain("Nothing is waiting");
  });

  it("shows the reason and reloads when a mark fails", async () => {
    api.markRefunded.mockReturnValue(
      throwError(() => ({ error: { message: "There is no refund due on this payment" } })),
    );
    await click("Mark as sent by hand");
    await click("Yes, I sent it");
    expect(toast.error).toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it("still marks a failed refund as sent by hand", async () => {
    await show({ ...fee, refund_status: "failed", refund_failure_reason: "Declined" });
    api.markRefunded.mockReturnValue(of({ ...fee, refunded: true }));
    await click("Mark as sent by hand");
    await click("Yes, I sent it");
    expect(api.markRefunded).toHaveBeenCalledWith("p1");
    expect(api.send).not.toHaveBeenCalled();
  });

  it("names the provider when a rejected one's subscription waits", async () => {
    const waiting: RefundDue = {
      ...fee,
      purpose: "subscription",
      booking_ref: null,
      booking_status: null,
      amount: 50,
      refund_status: "failed",
      refund_failure_reason: "Number not registered.",
    };
    await show(waiting);
    expect(text()).toContain("Subscription");
    expect(text()).toContain("The provider was rejected");

    api.markRefunded.mockReturnValue(of({ ...waiting, refunded: true }));
    await click("Mark as sent by hand");
    await click("Yes, I sent it");
    expect(toast.success).toHaveBeenCalledWith(
      "M50.00 for Lineo Mokoena's subscription marked as sent back",
    );
  });

  it("says why the list could not load", async () => {
    api.list.mockReturnValue(throwError(() => new Error("down")));
    fixture = TestBed.createComponent(Refunds);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(text()).toContain("Something went wrong");
  });
});
