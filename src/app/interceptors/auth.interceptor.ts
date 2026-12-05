import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpHandlerFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, switchMap, throwError, Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { Auth } from "../services/auth";

let isRefreshing = false;

/** Sends the access token to the PlugMe API, handles 401 errors with token refresh. */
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
    catchError((error) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isRefreshing
      ) {
        return handle401Error(request, next, auth, router);
      }
      return throwError(() => error);
    }),
  );
};

function handle401Error(
  request: HttpRequest<unknown>,
  next: HttpHandlerFn,
  auth: Auth,
  router: Router,
): Observable<HttpEvent<unknown>> {
  isRefreshing = true;

  return auth.refreshToken().pipe(
    switchMap(() => {
      isRefreshing = false;
      const token = auth.token;
      return next(
        request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }),
      );
    }),
    catchError((error) => {
      isRefreshing = false;
      // Clear session directly without calling API endpoint
      auth.clearSession();
      void router.navigateByUrl("/");
      return throwError(() => error);
    }),
  );
}
