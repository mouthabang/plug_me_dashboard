import { HttpClient } from "@angular/common/http";
import { Service, computed, inject, signal } from "@angular/core";
import { Observable, tap } from "rxjs";
import { environment } from "../../environments/environment";
import { NotAdminError } from "./api-error";
import { Authenticated, LoginResult, Me, OtpChallenge } from "./api.models";

const SESSION_KEY = "plugme.dashboard.session";

interface Session {
  token: string;
  /** Epoch milliseconds. */
  expiresAt: number;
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

  /** The API keeps no session: forgetting the token is what signs out. */
  logout(): void {
    this.session.set(null);
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Storage can be unavailable.
    }
  }

  private start(result: Authenticated, keepLoggedIn: boolean): void {
    if (result.user.role.name !== "admin") {
      throw new NotAdminError("Only admins can sign in to the dashboard.");
    }
    this.logout();
    const session: Session = {
      token: result.access_token,
      expiresAt: Date.now() + result.expires_in * 1000,
      user: result.user,
    };
    this.session.set(session);
    try {
      (keepLoggedIn ? localStorage : sessionStorage).setItem(
        SESSION_KEY,
        JSON.stringify(session),
      );
    } catch {
      // Storage can be unavailable; the session lasts until the tab closes.
    }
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
