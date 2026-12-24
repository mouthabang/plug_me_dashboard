import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { Admins } from "./admins";

describe("Admins", () => {
  const admin = {
    id: "admin-id",
    role: { id: "role-id", name: "admin" },
    first_name: "Thabo",
    last_name: "Mofolo",
    email: "thabo@example.com",
    phone_number: null,
    status: "active",
    verified_at: null,
    created_at: "2026-01-01T00:00:00Z",
  };

  it("lists the admins and suspends one through the users route", async () => {
    await TestBed.configureTestingModule({
      imports: [Admins],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Admins);
    fixture.detectChanges();

    http
      .expectOne((req) => req.url === `${environment.apiUrl}admins`)
      .flush({
        data: [admin],
        meta: { total: 1, page: 1, limit: 20, last_page: 1 },
      });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Thabo Mofolo");

    fixture.componentInstance.toggleStatus(fixture.componentInstance.result()!.data[0]);
    const request = http.expectOne(`${environment.apiUrl}users/admin-id`);
    expect(request.request.method).toBe("PATCH");
    expect(request.request.body).toEqual({ status: "suspended" });
  });

  it("asks in the dialog before it deletes an admin, then loads the list again", async () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    TestBed.configureTestingModule({
      imports: [Admins],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Admins);
    fixture.detectChanges();
    const list = () => http.expectOne((req) => req.url === `${environment.apiUrl}admins`);
    const meta = { total: 1, page: 1, limit: 20, last_page: 1 };
    list().flush({ data: [admin], meta });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const click = (root: Element, text: string) =>
      [...root.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!.click();
    const dialog = el.querySelector("dialog")!;
    click(el.querySelector("tbody")!, "Delete");
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("Delete Thabo Mofolo?");
    expect(dialog.textContent).toContain("stays in the audit logs");
    expect(dialog.textContent).not.toContain("bookings");

    click(dialog, "Delete account");
    const request = http.expectOne(`${environment.apiUrl}users/admin-id`);
    expect(request.request.method).toBe("DELETE");
    request.flush(null);
    expect(dialog.open).toBe(false);
    list().flush({ data: [], meta });
    fixture.detectChanges();
    expect(el.textContent).toContain("Nobody found");
  });
});
