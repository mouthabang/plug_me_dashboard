import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { Auth } from "../services/auth";

export const requireAdmin: CanActivateFn = () =>
  inject(Auth).isSignedIn || inject(Router).parseUrl("/");

export const requireGuest: CanActivateFn = () =>
  !inject(Auth).isSignedIn || inject(Router).parseUrl("/dashboard");
