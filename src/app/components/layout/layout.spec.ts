import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { provideRouter } from "@angular/router";
import { Layout } from "./layout";

describe("Layout", () => {
  let component: Layout;
  let fixture: ComponentFixture<Layout>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Layout],
      providers: [provideRouter([]), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(Layout);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("moves focus to the content without leaving the page", () => {
    document.body.appendChild(fixture.nativeElement);
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a[href="#main-content"]');
    const scroll = vi.fn();
    // jsdom has no scrollIntoView.
    fixture.nativeElement.querySelector("main").scrollIntoView = scroll;
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });

    link.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe("main-content");
    expect(scroll).toHaveBeenCalled();
  });
});
