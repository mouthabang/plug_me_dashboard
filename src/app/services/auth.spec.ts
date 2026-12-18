import { TestBed } from "@angular/core/testing";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { Router, UrlTree, provideRouter } from "@angular/router";
import { environment } from "../../environments/environment";
import { requireAdmin, requireGuest } from "../guards/auth.guard";
import { authInterceptor } from "../interceptors/auth.interceptor";
import { Authenticated, RoleName } from "./api.models";
import { Auth } from "./auth";
import { UsersApi } from "./users-api";

const signedIn = (role: RoleName): Authenticated => ({
  status: "authenticated",
  access_token: "token",
  expires_in: 3600,
  user: {
    id: "user-id",
    role: { id: "role-id", name: role },
    first_name: "Ada",
    last_name: "Lovelace",
    email: "ada@example.com",
    phone_number: null,
    profile_picture: null,
    status: "active",
    verified_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    last_login_at: null,
    permissions: [],
  },
});

describe("Auth", () => {
  let auth: Auth;
  let http: HttpTestingController;

  const guard = (fn: typeof requireAdmin) =>
    TestBed.runInInjectionContext(() => fn(null as never, null as never)) as
      boolean | UrlTree;
  const signIn = (role: RoleName, error = () => {}) => {
    auth.login("ada@example.com", "password", false).subscribe({ error });
    http.expectOne(`${environment.apiUrl}auth/login`).flush(signedIn(role));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(Auth);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    auth.clearSession();
    http.verify();
  });

  it("signs admins in, and sends their token", () => {
    expect(guard(requireAdmin).toString()).toBe("/");
    signIn("admin");

    expect(auth.isSignedIn).toBe(true);
    expect(guard(requireAdmin)).toBe(true);
    expect(guard(requireGuest).toString()).toBe("/dashboard");

    TestBed.inject(UsersApi)
      .list({ page: 1, limit: 20, role: "client" })
      .subscribe();
    const list = http.expectOne((r) => r.url === `${environment.apiUrl}users`);
    expect(list.request.headers.get("Authorization")).toBe("Bearer token");
    expect(list.request.params.toString()).toBe("page=1&limit=20&role=client");
    list.flush({ data: [], meta: {} });
  });

  it("refuses everyone else", () => {
    const error = vi.fn();
    signIn("client", error);
    expect(error).toHaveBeenCalled();
    expect(auth.isSignedIn).toBe(false);
  });

  it("signs out at once, and sends the old token to the API", () => {
    signIn("admin");
    auth.logout().subscribe({ error: () => undefined });

    expect(auth.isSignedIn).toBe(false);
    const logout = http.expectOne(`${environment.apiUrl}auth/logout`);
    expect(logout.request.headers.get("Authorization")).toBe("Bearer token");
    logout.flush(null, { status: 0, statusText: "Network error" });
    expect(auth.isSignedIn).toBe(false);
  });

  it("signs out once the API refuses the token", () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigateByUrl")
      .mockResolvedValue(true);
    signIn("admin");

    TestBed.inject(UsersApi)
      .list({ page: 1, limit: 1 })
      .subscribe({ error: () => undefined });
    http
      .expectOne((r) => r.url === `${environment.apiUrl}users`)
      .flush(null, { status: 401, statusText: "Unauthorized" });

    expect(auth.isSignedIn).toBe(false);
    expect(navigate).toHaveBeenCalledWith("/");
    // The API has no refresh tokens: nothing asks for one.
    http.expectNone(`${environment.apiUrl}auth/refresh`);
  });

  it("stays signed in when the API refuses an action (403)", () => {
    signIn("admin");

    TestBed.inject(UsersApi)
      .list({ page: 1, limit: 1 })
      .subscribe({ error: () => undefined });
    http
      .expectOne((r) => r.url === `${environment.apiUrl}users`)
      .flush(null, { status: 403, statusText: "Forbidden" });

    expect(auth.isSignedIn).toBe(true);
  });
});
