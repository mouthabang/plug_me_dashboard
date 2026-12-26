import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
} from "@angular/core";
import { DatePipe, TitleCasePipe } from "@angular/common";
import { FormsModule, NgForm } from "@angular/forms";
import { ActivatedRoute } from "@angular/router";
import { finalize } from "rxjs";
import { Avatar } from "../../components/avatar/avatar";
import { apiErrorMessage } from "../../services/api-error";
import { Auth } from "../../services/auth";
import {
  MAX_PICTURE_BYTES,
  PICTURE_TYPES,
  ProfileApi,
} from "../../services/profile-api";
import { compressImage } from "../../services/compress-image";
import { ToastService } from "../../services/toast";

const MIN_PASSWORD_LENGTH = 8;
/** Larger photos are refused before they are even read. */
const MAX_SOURCE_BYTES = 30 * 1024 * 1024;

@Component({
  selector: "app-profile",
  imports: [Avatar, DatePipe, FormsModule, TitleCasePipe],
  templateUrl: "./profile.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile {
  private readonly auth = inject(Auth);
  private readonly api = inject(ProfileApi);
  private readonly toast = inject(ToastService);

  readonly user = this.auth.user;
  readonly pictureTypes = PICTURE_TYPES.join(",");
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  // Picture
  /** The chosen file, shown while it uploads. */
  readonly preview = signal<string | null>(null);
  readonly pictureBusy = signal(false);
  readonly pictureSrc = computed(
    () => this.preview() ?? this.user()?.profile_picture ?? null,
  );

  // Personal information: reset to the saved values whenever the user changes.
  readonly firstName = linkedSignal(() => this.user()?.first_name ?? "");
  readonly lastName = linkedSignal(() => this.user()?.last_name ?? "");
  readonly savingDetails = signal(false);
  readonly detailsChanged = computed(() => {
    const user = this.user();
    return (
      !!user &&
      (this.firstName().trim() !== user.first_name ||
        this.lastName().trim() !== user.last_name)
    );
  });

  // Password
  readonly currentPassword = signal("");
  readonly newPassword = signal("");
  readonly confirmPassword = signal("");
  readonly showPasswords = signal(false);
  readonly changingPassword = signal(false);
  readonly passwordProblem = computed(() => {
    const password = this.newPassword();
    const confirm = this.confirmPassword();
    if (password && password.length < MIN_PASSWORD_LENGTH)
      return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    if (confirm && confirm !== password) return "The passwords don't match.";
    return null;
  });

  constructor() {
    // The page scrolls inside the layout, so the router can't scroll to #security, nor to the top
    // after a page that was scrolled down.
    const fragment = inject(ActivatedRoute).snapshot.fragment;
    afterNextRender(() => {
      if (fragment) document.getElementById(fragment)?.scrollIntoView();
      else document.getElementById("main-content")?.parentElement?.scrollTo?.(0, 0);
    });
  }

  async onPictureChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ""; // Choosing the same file again still fires (change).
    if (!file) return;

    if (!PICTURE_TYPES.includes(file.type)) {
      this.toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      this.toast.error("The image must be 30 MB or smaller.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    this.preview.set(previewUrl);
    this.pictureBusy.set(true);
    const done = () => {
      this.pictureBusy.set(false);
      this.preview.set(null);
      URL.revokeObjectURL(previewUrl);
    };

    const picture = await compressImage(file);
    if (picture.size > MAX_PICTURE_BYTES) {
      done();
      this.toast.error("This image is too large. Choose one under 10 MB.");
      return;
    }

    this.api
      .uploadPicture(picture)
      .pipe(finalize(done))
      .subscribe({
        next: (me) => {
          this.auth.setUser(me);
          this.toast.success("Profile picture updated.");
        },
        error: (error) => this.toast.error(apiErrorMessage(error)),
      });
  }

  removePicture(): void {
    this.pictureBusy.set(true);
    this.api
      .removePicture()
      .pipe(finalize(() => this.pictureBusy.set(false)))
      .subscribe({
        next: (me) => {
          this.auth.setUser(me);
          this.toast.success("Profile picture removed.");
        },
        error: (error) => this.toast.error(apiErrorMessage(error)),
      });
  }

  saveDetails(form: NgForm): void {
    if (form.invalid || !this.detailsChanged()) return;

    this.savingDetails.set(true);
    this.api
      .update({
        first_name: this.firstName().trim(),
        last_name: this.lastName().trim(),
      })
      .pipe(finalize(() => this.savingDetails.set(false)))
      .subscribe({
        next: (me) => {
          this.auth.setUser(me);
          this.toast.success("Your details were saved.");
        },
        error: (error) => this.toast.error(apiErrorMessage(error)),
      });
  }

  resetDetails(): void {
    this.firstName.set(this.user()?.first_name ?? "");
    this.lastName.set(this.user()?.last_name ?? "");
  }

  changePassword(form: NgForm): void {
    if (form.invalid || this.passwordProblem()) return;

    this.changingPassword.set(true);
    this.api
      .changePassword(
        this.currentPassword(),
        this.newPassword(),
        this.confirmPassword(),
      )
      .pipe(finalize(() => this.changingPassword.set(false)))
      .subscribe({
        next: () => {
          form.resetForm();
          this.currentPassword.set("");
          this.newPassword.set("");
          this.confirmPassword.set("");
          this.showPasswords.set(false);
          this.toast.success("Your password was changed.");
        },
        error: (error) => this.toast.error(apiErrorMessage(error)),
      });
  }
}
