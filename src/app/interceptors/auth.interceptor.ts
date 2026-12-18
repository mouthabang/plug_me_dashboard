import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, throwError } from "rxjs";
import { environment } from "../../environments/environment";
import { Auth } from "../services/auth";

/**
 * Sends the access token to the PlugMe API. The API has no refresh tokens, so a 401
 * means the session is over (expired, or signed out elsewhere): back to sign in.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const token = auth.token;

  if (
    !token ||
    !request.url.startsWith(environment.apiUrl) ||
    // Don't add auth header to auth endpoints, except logout which requires auth
    (request.url.startsWith(`${environment.apiUrl}auth/`) &&
      !request.url.endsWith(`${environment.apiUrl}auth/logout`))
  ) {
    return next(request);
  }

  return next(
    request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }),
  ).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        auth.clearSession();
        void router.navigateByUrl("/");
      }
      return throwError(() => error);
    }),
  );
};
