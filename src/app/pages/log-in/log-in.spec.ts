import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { NgForm } from "@angular/forms";
import { provideRouter } from "@angular/router";
import { LogIn } from "./log-in";

describe("LogIn", () => {
  let component: LogIn;
  let fixture: ComponentFixture<LogIn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LogIn],
      providers: [provideRouter([]), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(LogIn);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("offers only the sign-in the API has: no Google or X buttons", () => {
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector("#google-btn")).toBeNull();
    expect(page.textContent).not.toContain("Sign in with X");
    expect(page.textContent).not.toContain("or continue with");
    expect(page.querySelector('button[type="submit"]')?.textContent).toContain("Sign in");
  });

  describe("after too many tries", () => {
    let http: HttpTestingController;
    const page = () => fixture.nativeElement as HTMLElement;
    const button = () => page().querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const form = { invalid: false } as NgForm;
    const block = (url: string, seconds: string, code: string, reason: string) => {
      http.expectOne((request) => request.url.endsWith(url)).flush(
        { code, message: `${reason} Try again in 15 minutes.` },
        { status: 429, statusText: "Too Many Requests", headers: { "Retry-After": seconds } },
      );
      fixture.detectChanges();
    };
    const pass = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };

    beforeEach(() => {
      vi.useFakeTimers();
      http = TestBed.inject(HttpTestingController);
      component.email.set("ada@example.com");
      component.password.set("wrong");
    });
    afterEach(() => {
      http.verify();
      vi.useRealTimers();
    });

    it("counts down on the button, for that account only, then takes the message away", () => {
      component.onSubmit(form);
      block("auth/login", "900", "account_locked", "Too many wrong passwords.");
      expect(button().textContent).toContain("15:00");
      expect(button().disabled).toBe(true);
      expect(component.error()).toBe("Too many wrong passwords.");
      component.onSubmit(form);
      http.expectNone(() => true);

      pass(1000);
      expect(button().textContent).toContain("14:59");
      pass(899_000);
      expect(button().textContent).toContain("Sign in");
      expect(component.error()).toBeNull();
    });

    it("lets another account sign in, and this one once its password was reset", () => {
      component.onSubmit(form);
      block("auth/login", "900", "account_locked", "Too many wrong passwords.");
      component.email.set("other@example.com");
      expect(component.retryIn()).toBeNull();
      component.email.set("Ada@example.com ");
      expect(component.retryIn()).toBe("15:00");
      component.onResetDone("Your password was changed.");
      expect(component.retryIn()).toBeNull();
    });

    it("sends a new code after a locked one, which never works again", () => {
      const otp = (id: string) => ({
        id,
        sent_to: "a***@example.com",
        resend_at: new Date(Date.now() + 60_000).toISOString(),
      });
      component.onSubmit(form);
      http
        .expectOne((request) => request.url.endsWith("auth/login"))
        .flush({ status: "otp_required", otp: otp("one") });
      fixture.detectChanges();
      expect(page().textContent).toContain("Resend in 01:00");

      component.code.set("123456");
      component.onVerify();
      block("otp/verify", "900", "account_locked", "Too many wrong codes.");
      expect(button().textContent).toContain("15:00");
      expect(page().textContent).not.toContain("Resend");

      pass(900_000);
      expect(button().textContent).toContain("Send a new code");
      expect(button().disabled).toBe(false);
      component.onVerify();
      http.expectOne((request) => request.url.endsWith("otp/resend")).flush(otp("two"));
      fixture.detectChanges();
      expect(button().textContent).toContain("Confirm and sign in");
    });
  });
});
