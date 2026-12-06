import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { Me } from "./api.models";

export type ProfileChanges = Pick<Me, "first_name" | "last_name">;

/** What the PlugMe API accepts as a profile picture. */
export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** The most the API takes in one upload. Pictures are compressed well below it first. */
export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

/** The signed-in user's own account. */
@Service()
export class ProfileApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}users/me`;

  update(changes: ProfileChanges): Observable<Me> {
    return this.http.patch<Me>(this.url, changes);
  }

  uploadPicture(picture: Blob): Observable<Me> {
    const body = new FormData();
    body.append("picture", picture, "picture");
    return this.http.put<Me>(`${this.url}/picture`, body);
  }

  removePicture(): Observable<Me> {
    return this.http.delete<Me>(`${this.url}/picture`);
  }

  changePassword(
    currentPassword: string,
    password: string,
    passwordConfirm: string,
  ): Observable<void> {
    return this.http.patch<void>(`${this.url}/password`, {
      current_password: currentPassword,
      password,
      password_confirm: passwordConfirm,
    });
  }
}
