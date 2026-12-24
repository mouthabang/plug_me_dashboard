import { HttpErrorResponse } from "@angular/common/http";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { Subject, of, throwError } from "rxjs";
import { Page, User } from "../../services/api.models";
import { ToastService } from "../../services/toast";
import { UsersApi } from "../../services/users-api";
import { Users } from "./users";

describe("Users", () => {
  let component: Users;
  let fixture: ComponentFixture<Users>;
  const user = {
    id: "u",
    first_name: "Lineo",
    last_name: "Mokoena",
    email: null,
    phone_number: "+26658123456",
    status: "active",
    role: { id: "r", name: "client" },
    created_at: "2026-12-14T10:00:00Z",
  } as unknown as User;
  const page = (number = 1): Page<User> => ({
    data: [user],
    meta: { total: 21, page: number, limit: 20, last_page: 2 },
  });
  const api = { list: vi.fn(), remove: vi.fn(), setStatus: vi.fn() };
  const toast = { success: vi.fn() };
  const el = () => fixture.nativeElement as HTMLElement;
  const dialog = () => el().querySelector("dialog")!;
  const button = (root: HTMLElement, text: string) =>
    [...root.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;

  beforeEach(() => {
    vi.clearAllMocks();
    api.list.mockReturnValue(of(page()));
    // jsdom draws no dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    TestBed.configureTestingModule({
      imports: [Users],
      providers: [
        provideRouter([]),
        { provide: UsersApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(Users);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const ask = () => {
    button(el().querySelector("tbody")!, "Delete").click();
    fixture.detectChanges();
  };

  it("asks before it deletes, and says what stays", () => {
    ask();
    expect(dialog().open).toBe(true);
    expect(dialog().textContent).toContain("Delete Lineo Mokoena?");
    expect(dialog().textContent).toContain("bookings and payments stay");

    button(dialog(), "Cancel").click();
    expect(dialog().open).toBe(false);
    expect(api.remove).not.toHaveBeenCalled();
  });

  it("deletes once, then leaves the page that it emptied", () => {
    component.goTo(2);
    fixture.detectChanges();
    const answer = new Subject<void>();
    api.remove.mockReturnValue(answer);
    ask();
    const remove = button(dialog(), "Delete account");
    remove.click();
    remove.click();
    fixture.detectChanges();
    expect(api.remove).toHaveBeenCalledTimes(1);
    expect(api.remove).toHaveBeenCalledWith("u");
    const esc = new Event("cancel", { cancelable: true });
    dialog().dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);

    answer.next();
    expect(dialog().open).toBe(false);
    expect(toast.success).toHaveBeenCalledWith("Lineo Mokoena's account was deleted.");
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
  });

  it("says in the dialog why someone can't be deleted yet", () => {
    const message = "Booking PM-1 is still open. Delete the account once it is completed or cancelled";
    api.remove.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { message } })),
    );
    ask();
    button(dialog(), "Delete account").click();
    fixture.detectChanges();
    expect(dialog().open).toBe(true);
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(message);
    expect(button(dialog(), "Delete account").disabled).toBe(false);
  });
});
