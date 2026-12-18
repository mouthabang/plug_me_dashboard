import { ComponentFixture, TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { ProblemReport } from "../../services/api.models";
import { ReportsApi } from "../../services/reports-api";
import { Reports } from "./reports";

const report: ProblemReport = {
  id: "r1",
  reporter_name: "Lineo Mokoena",
  reporter_phone: "+26658123456",
  reporter_role: "client",
  booking_ref: "PM-2041",
  reason: "no_show",
  details: "Nobody came.",
  status: "open",
  resolved_at: null,
  resolution_note: null,
  fee_refunded: false,
  created_at: "2026-12-17T08:00:00Z",
};
const page = (data: ProblemReport[]) =>
  of({ data, meta: { total: data.length, page: 1, limit: 25, last_page: 1 } });

describe("Reports", () => {
  const api = { list: vi.fn(), resolve: vi.fn() };
  let fixture: ComponentFixture<Reports>;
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
    api.list.mockReturnValue(page([report]));
    TestBed.configureTestingModule({
      imports: [Reports],
      providers: [{ provide: ReportsApi, useValue: api }],
    });
    fixture = TestBed.createComponent(Reports);
    await fixture.whenStable();
  });

  it("starts with the open reports, with who to call", () => {
    expect(api.list).toHaveBeenCalledWith({ page: 1, limit: 25, status: "open" });
    expect(text()).toContain("Did not turn up");
    expect(
      fixture.nativeElement.querySelector('a[href="tel:+26658123456"]'),
    ).toBeTruthy();
  });

  const resolveButton = () =>
    [...fixture.nativeElement.querySelectorAll("button")].find(
      (b: HTMLButtonElement) => b.textContent?.trim() === "Resolve",
    ) as HTMLButtonElement;
  const typeNote = async (value: string) => {
    const box = fixture.nativeElement.querySelector("textarea") as HTMLTextAreaElement;
    box.value = value;
    box.dispatchEvent(new Event("input"));
    await fixture.whenStable();
  };

  it("resolves only with a note, then reloads", async () => {
    api.resolve.mockReturnValue(of({ ...report, status: "resolved" }));
    await click("Mark resolved");
    expect(api.resolve).not.toHaveBeenCalled();
    expect(resolveButton().disabled).toBe(true);

    await typeNote("ok");
    expect(resolveButton().disabled).toBe(true);

    await typeNote("  Called both; sorted.  ");
    api.list.mockReturnValue(page([]));
    await click("Resolve");
    expect(api.resolve).toHaveBeenCalledWith("r1", "Called both; sorted.", false);
    expect(text()).toContain("No open reports");
  });

  it("can send the booking fee back with the resolution", async () => {
    api.resolve.mockReturnValue(of({ ...report, status: "resolved", fee_refunded: true }));
    await click("Mark resolved");
    await typeNote("The provider did not come.");
    const box = fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    await fixture.whenStable();
    await click("Resolve");
    expect(api.resolve).toHaveBeenCalledWith("r1", "The provider did not come.", true);
  });

  it("shows the note and the refund on a resolved report", async () => {
    api.list.mockReturnValue(
      page([{ ...report, status: "resolved", resolved_at: "2026-12-18T09:00:00Z", resolution_note: "Fee goes back.", fee_refunded: true }]),
    );
    await click("All");
    expect(fixture.nativeElement.querySelector('[data-testid="resolution-note"]')?.textContent).toContain("Fee goes back.");
    expect(text()).toContain("Fee sent to Refunds");
  });

  it("shows why the list could not load", async () => {
    api.list.mockReturnValue(throwError(() => new Error("down")));
    await click("All");
    expect(api.list).toHaveBeenLastCalledWith({ page: 1, limit: 25, status: undefined });
    expect(text()).toContain("Something went wrong");
  });
});
