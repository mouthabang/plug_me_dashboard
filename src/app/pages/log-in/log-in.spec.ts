import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideHttpClientTesting } from "@angular/common/http/testing";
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
});
