import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { PlatformSettingsApi } from "../../services/platform-settings-api";
import { ToastService } from "../../services/toast";
import { Settings, dayLabel, todayInLesotho } from "./settings";

describe("Settings", () => {
  const api = { get: vi.fn(), setFreeUntil: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn() };
  let fixture: ComponentFixture<Settings>;
  const page = () => fixture.nativeElement as HTMLElement;
  const status = () => page().querySelector('[data-testid="free-status"]')?.textContent ?? "";
  const show = async (date: string | null) => {
    api.get.mockReturnValue(of({ free_subscription_until: date, updated_at: "" }));
    fixture = TestBed.createComponent(Settings);
    await fixture.whenStable();
  };
  const submit = async (value: string) => {
    page().querySelector<HTMLInputElement>("#free-until")!.value = value;
    page().querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await fixture.whenStable();
  };

  beforeEach(() => {
    vi.resetAllMocks();
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    api.setFreeUntil.mockImplementation((date) => of({ free_subscription_until: date, updated_at: "" }));
    TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        { provide: PlatformSettingsApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it("says until when it is free, and when payment starts", async () => {
    await show("2098-12-31");
    expect(status()).toContain("On until 31 December 2098");
    expect(status()).toContain("Payment starts on 1 January 2099");
  });

  it("says when it has ended or is off", async () => {
    await show("2020-01-31");
    expect(status()).toContain("Ended on 31 January 2020");
    await show(null);
    expect(status()).toContain("Off");
    expect(page().querySelector("form")?.textContent).not.toContain("End it now");
  });

  it("saves a new date", async () => {
    await show(null);
    await submit("2098-03-31");
    expect(api.setFreeUntil).toHaveBeenCalledWith("2098-03-31");
    expect(status()).toContain("On until 31 March 2098");
  });

  it("refuses no date and a day that is over", async () => {
    await show("2098-12-31");
    await submit("");
    expect(page().querySelector("#free-error")?.textContent).toContain("Choose the last free day");
    await submit("2020-01-01");
    expect(page().querySelector("#free-error")?.textContent).toContain("today or a later day");
    expect(api.setFreeUntil).not.toHaveBeenCalled();
  });

  it("ends it only from the confirmation", async () => {
    await show("2098-12-31");
    [...page().querySelectorAll("form button")].find((b) => b.textContent?.includes("End it now"))!.dispatchEvent(new Event("click"));
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(api.setFreeUntil).not.toHaveBeenCalled();
    fixture.componentInstance.end();
    await fixture.whenStable();
    expect(api.setFreeUntil).toHaveBeenCalledWith(null);
    expect(status()).toContain("Off");
  });

  it("keeps the saved date when saving fails", async () => {
    await show("2098-12-31");
    api.setFreeUntil.mockReturnValue(throwError(() => new Error("down")));
    await submit("2098-01-01");
    expect(toast.error).toHaveBeenCalled();
    expect(status()).toContain("31 December 2098");
  });

  it("counts days in Lesotho", () => {
    expect(todayInLesotho(new Date("2026-12-31T22:30:00Z"))).toBe("2027-01-01");
    expect(dayLabel("2026-12-31", 1)).toBe("1 January 2027");
  });
});
