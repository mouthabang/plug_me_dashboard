import {
  ChangeDetectionStrategy,
  Component,
  inject,
  AfterViewInit,
  NO_ERRORS_SCHEMA,
  signal,
} from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { FormsModule, NgForm } from "@angular/forms";

declare var google: any;

@Component({
  imports: [RouterLink, FormsModule],
  selector: "app-log-in",
  styleUrl: "./log-in.scss",
  templateUrl: "./log-in.html",
  schemas: [NO_ERRORS_SCHEMA],
})
export class LogIn {
  clientId =
    "170568683405-soeutvickbsgg9iu2mu75capevak6pne.apps.googleusercontent.com";
  readonly showPassword = signal(false);
  readonly keepLoggedIn = signal(false);

  readonly email = signal("");
  readonly password = signal("");

  ngAfterViewInit() {
    // Ensure google object exists (script loaded)
    if (typeof google !== "undefined") {
      google.accounts.id.initialize({
        client_id: this.clientId,
        callback: (response: any) => this.handleCredentialResponse(response),
        auto_select: false,
      });

      google.accounts.id.renderButton(document.getElementById("google-btn"), {
        theme: "outline",
        size: "large",
      });
    }
  }

  handleCredentialResponse(response: any) {
    // The response.credential here is a JWT, must be sent to the backend for verification
    console.log("ID Token:", response);
  }

  togglePassword(): void {
    this.showPassword.update((v) => !v);
  }

  toggleKeepLoggedIn(): void {
    this.keepLoggedIn.update((v) => !v);
  }

  onSubmit(form: NgForm): void {
    if (form.invalid) return;

    const payload = {
      email: this.email(),
      password: this.password(),
      keepLoggedIn: this.keepLoggedIn(),
    };

    console.log("Sign in payload:", payload);
    // TODO: call your auth API, then redirect
    // this.router.navigateByUrl('/dashboard');
  }

  onSignedIn(data: any) {
    console.log("User authenticated:", data.user);
    // The backend at authUrl should verify the token and return a session
  }

  onError(err: Error) {
    console.error("One Tap error:", err);
  }
}
