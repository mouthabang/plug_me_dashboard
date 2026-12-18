import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Observable, of, throwError } from "rxjs";
import { AuditLog, Page } from "../../services/api.models";
import { AuditLogsApi } from "../../services/audit-logs-api";
import { AuditLogs } from "./audit-logs";

describe("AuditLogs", () => {
  let component: AuditLogs;
  let fixture: ComponentFixture<AuditLogs>;

  const empty: Page<AuditLog> = {
    data: [],
    meta: { total: 0, page: 1, limit: 25, last_page: 1 },
  };
  const api = {
    list: vi.fn(() => of(empty)),
    actions: vi.fn<() => Observable<string[]>>(),
  };

  const create = async () => {
    await TestBed.configureTestingModule({
      imports: [AuditLogs],
      providers: [{ provide: AuditLogsApi, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(AuditLogs);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const options = () =>
    [...fixture.nativeElement.querySelectorAll('select[aria-label="Action"] option')].map(
      (option) => (option as HTMLOptionElement).textContent?.trim(),
    );

  beforeEach(() => vi.clearAllMocks());

  it("filters by the actions the API has recorded, in words", async () => {
    api.actions.mockReturnValue(of(["users.update", "payments.refund_send", "PATCH /something/new"]));
    await create();
    fixture.detectChanges();

    expect(api.actions).toHaveBeenCalled();
    expect(component.actions()).toEqual([
      { value: "PATCH /something/new", label: "PATCH /something/new" },
      { value: "payments.refund_send", label: "Sent a booking fee back" },
      { value: "users.update", label: "Updated a user" },
    ]);
    // Only what was recorded: no hard-coded list.
    expect(options()).toEqual([
      "All actions",
      "PATCH /something/new",
      "Sent a booking fee back",
      "Updated a user",
    ]);
  });

  it("still lists the logs when the actions can't be loaded", async () => {
    api.actions.mockReturnValue(throwError(() => new Error("offline")));
    await create();
    fixture.detectChanges();

    expect(api.list).toHaveBeenCalled();
    expect(component.actionsError()).toBe(true);
    expect(options()).toEqual(["All actions (couldn't load the list)"]);
  });

  it("asks the API for one action when one is picked", async () => {
    api.actions.mockReturnValue(of(["users.delete"]));
    await create();

    component.onFilter("action", { target: { value: "users.delete" } } as unknown as Event);

    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ action: "users.delete", page: 1 }));
  });
});
