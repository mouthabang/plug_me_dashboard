import { ActivatedRouteSnapshot, ViewTransitionInfo } from "@angular/router";

/**
 * The profile slides in, and out again on the way back, as Flutter's shared axis does it. The
 * movement is in styles.scss, by `data-profile-slide`. Every other page change stays as it is:
 * without the attribute nothing on the page takes part.
 */
export function slideProfile({ transition, from, to }: ViewTransitionInfo): void {
  const root = document.documentElement;
  const main = document.getElementById("main-content");
  const [was, is] = [isProfile(from), isProfile(to)];
  // Without `main` it is the sign-in page.
  if (was === is || !main) return;

  root.dataset["profileSlide"] = is ? "in" : "out";
  const top = main.getBoundingClientRect().top;
  void transition.updateCallbackDone
    .then(() => {
      // The new page can be scrolled less far: the old one's picture stays where it was.
      const now = document.getElementById("main-content") ?? main;
      const by = top - now.getBoundingClientRect().top;
      root.style.setProperty("--old-page-y", `${by}px`);
    })
    .catch(() => undefined);
  const tidy = () => {
    // A quick next click has its own by now.
    if (current !== transition) return;
    delete root.dataset["profileSlide"];
    root.style.removeProperty("--old-page-y");
  };
  current = transition;
  void transition.finished.then(tidy, tidy);
}

let current: ViewTransitionInfo["transition"] | undefined;

function isProfile(route: ActivatedRouteSnapshot): boolean {
  let page = route;
  while (page.firstChild) page = page.firstChild;
  return page.routeConfig?.path === "profile";
}
