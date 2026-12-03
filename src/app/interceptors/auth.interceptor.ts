import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { tap } from "rxjs";
import { environment } from "../../environments/environment";
import { Auth } from "../services/auth";

/** Sends the access token to the PlugMe API only, and signs out once it is refused. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const token = auth.token;

  if (
    !token ||
    !request.url.startsWith(environment.apiUrl) ||
    // A 401 from these means wrong credentials.
    request.url.startsWith(`${environment.apiUrl}auth/`)
  ) {
    return next(request);
  }

  return next(
    request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }),
  ).pipe(
    tap({
      error: (error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 401 &&
          auth.token === token
        ) {
          auth.logout();
          void router.navigateByUrl("/");
        }
      },
    }),
  );
};
