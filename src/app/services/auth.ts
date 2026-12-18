import { HttpClient } from "@angular/common/http";
import { Service, computed, inject, signal } from "@angular/core";
import { Observable, tap, throwError } from "rxjs";
import { environment } from "../../environments/environment";
import { NotAdminError } from "./api-error";
import {
  Authenticated,
  LoginResult,
  Me,
  OtpChallenge,
  TokenRefresh,
} from "./api.models";

const SESSION_KEY = "plugme.dashboard.session";

interface Session {
  token: string;
  /** Epoch milliseconds. */
  expiresAt: number;
  refreshToken?: string;
  refreshExpiresAt?: number;
  user: Me;
}

/** Signs admins in and out, and holds their access token. */
@Service()
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly session = signal<Session | null>(readSession());

  readonly user = computed(() => this.session()?.user ?? null);

  get token(): string | null {
    const session = this.session();
    return session && session.expiresAt > Date.now() ? session.token : null;
  }

  get isSignedIn(): boolean {
    return this.token !== null;
  }

  /** Answers with a challenge instead of a session on an account's first sign-in. */
  login(
    identifier: string,
    password: string,
    keepLoggedIn: boolean,
  ): Observable<LoginResult> {
    return this.http
      .post<LoginResult>(`${environment.apiUrl}auth/login`, {
        identifier,
        password,
      })
      .pipe(
        tap((result) => {
          if (result.status === "authenticated")
            this.start(result, keepLoggedIn);
        }),
      );
  }

  verifyOtp(
    otpId: string,
    code: string,
    keepLoggedIn: boolean,
  ): Observable<Authenticated> {
    return this.http
      .post<Authenticated>(`${environment.apiUrl}auth/otp/verify`, {
        otp_id: otpId,
        code,
      })
      .pipe(tap((result) => this.start(result, keepLoggedIn)));
  }

  resendOtp(otpId: string): Observable<OtpChallenge> {
    return this.http.post<OtpChallenge>(
      `${environment.apiUrl}auth/otp/resend`,
      {
        otp_id: otpId,
      },
    );
  }

  /** Answers alike whether or not the account exists. */
  forgotPassword(identifier: string): Observable<OtpChallenge> {
    return this.http.post<OtpChallenge>(
      `${environment.apiUrl}auth/password/forgot`,
      { identifier },
    );
  }

  resetPassword(
    otpId: string,
    code: string,
    password: string,
    passwordConfirm: string,
  ): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(
      `${environment.apiUrl}auth/password/reset`,
      {
        otp_id: otpId,
        code,
        password,
        password_confirm: passwordConfirm,
      },
    );
  }

  refreshToken(): Observable<TokenRefresh> {
    const session = this.session();
    if (!session?.refreshToken) {
      return throwError(() => new Error("No refresh token available"));
    }

    return this.http
      .post<TokenRefresh>(`${environment.apiUrl}auth/refresh`, {
        refresh_token: session.refreshToken,
      })
      .pipe(
        tap((result) => {
          this.updateToken(result);
        }),
      );
  }

  /** Replaces the signed-in user, after they change their own account. */
  setUser(user: Me): void {
    const session = this.session();
    if (!session) return;

    const updatedSession: Session = { ...session, user };
    this.session.set(updatedSession);
    this.saveSession(updatedSession, keptLoggedIn());
  }

  private updateToken(result: TokenRefresh): void {
    const session = this.session();
    if (!session) return;

    const updatedSession: Session = {
      ...session,
      token: result.access_token,
      expiresAt: Date.now() + result.expires_in * 1000,
      refreshToken: result.refresh_token ?? session.refreshToken,
      refreshExpiresAt: result.refresh_expires_in
        ? Date.now() + result.refresh_expires_in * 1000
        : session.refreshExpiresAt,
    };

    this.session.set(updatedSession);
    this.saveSession(updatedSession, keptLoggedIn());
  }

  /**
   * Signs out on this device at once, then tells the API to end the session. The
   * session is cleared before the call, so a failed call (offline, expired token)
   * still signs the admin out. The token is sent by hand, as it is no longer kept.
   */
  logout(): Observable<void> {
    const token = this.token;
    this.clearSession();
    return this.http.post<void>(
      `${environment.apiUrl}auth/logout`,
      {},
      token ? { headers: { Authorization: `Bearer ${token}` } } : {},
    );
  }

  clearSession(): void {
    this.session.set(null);
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem("plugme.dashboard.lastLogin");
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem("plugme.dashboard.lastLogin");
    } catch {
      // Storage can be unavailable.
    }
  }

  private start(result: Authenticated, keepLoggedIn: boolean): void {
    if (result.user.role.name !== "admin") {
      throw new NotAdminError("Only admins can sign in to the dashboard.");
    }
    this.clearSession();
    const session: Session = {
      token: result.access_token,
      expiresAt: Date.now() + result.expires_in * 1000,
      refreshToken: result.refresh_token,
      refreshExpiresAt: result.refresh_expires_in
        ? Date.now() + result.refresh_expires_in * 1000
        : undefined,
      user: result.user,
    };
    this.session.set(session);
    this.saveSession(session, keepLoggedIn);
  }

  private saveSession(session: Session, keepLoggedIn?: boolean): void {
    try {
      const storage = keepLoggedIn !== false ? localStorage : sessionStorage;
      storage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Storage can be unavailable; the session lasts until the tab closes.
    }
  }
}

/** Whether the session is kept across browser restarts (localStorage) or only for the tab. */
function keptLoggedIn(): boolean {
  try {
    return localStorage.getItem(SESSION_KEY) !== null;
  } catch {
    return false;
  }
}

function readSession(): Session | null {
  try {
    const stored =
      localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
    const session = stored ? (JSON.parse(stored) as Session) : null;
    return session?.token && session.user && session.expiresAt > Date.now()
      ? session
      : null;
  } catch {
    return null;
  }
}
