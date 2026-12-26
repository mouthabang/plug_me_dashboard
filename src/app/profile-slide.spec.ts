import { ActivatedRouteSnapshot, ViewTransitionInfo } from "@angular/router";
import { slideProfile } from "./profile-slide";

describe("profile slide", () => {
  const root = document.documentElement;
  const slide = () => root.dataset["profileSlide"];
  /** The router hands over the outermost route. */
  const at = (path: string) =>
    ({ firstChild: { firstChild: null, routeConfig: { path } } }) as unknown as ActivatedRouteSnapshot;
  const go = (from: string, to: string) => {
    let finish!: () => void;
    const finished = new Promise<void>((done) => (finish = done));
    const transition = { finished, updateCallbackDone: Promise.resolve() };
    slideProfile({ from: at(from), to: at(to), transition } as unknown as ViewTransitionInfo);
    return async () => {
      finish();
      await finished;
      await Promise.resolve();
    };
  };

  beforeEach(() => {
    document.body.innerHTML = '<main id="main-content"></main>';
  });
  afterEach(() => {
    document.body.innerHTML = "";
    delete root.dataset["profileSlide"];
  });

  it("slides in to the profile and out from it, and tidies up", async () => {
    const opened = go("users", "profile");
    expect(slide()).toBe("in");
    await opened();
    expect(slide()).toBeUndefined();
    expect(root.style.getPropertyValue("--old-page-y")).toBe("");

    const closed = go("profile", "users");
    expect(slide()).toBe("out");
    await closed();
    expect(slide()).toBeUndefined();
  });

  it("leaves other page changes alone", () => {
    go("users", "payments");
    go("profile", "profile");
    expect(slide()).toBeUndefined();
  });

  it("does nothing from the sign-in page", () => {
    document.body.innerHTML = "";
    go("", "profile");
    expect(slide()).toBeUndefined();
  });

  it("keeps the next slide when a quick click ends this one", async () => {
    const opened = go("users", "profile");
    const closed = go("profile", "users");
    await opened();
    expect(slide()).toBe("out");
    await closed();
    expect(slide()).toBeUndefined();
  });
});
