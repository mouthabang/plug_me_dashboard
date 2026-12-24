import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { PlatformSettings } from "./api.models";

@Service()
export class PlatformSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}platform-settings`;

  get(): Observable<PlatformSettings> {
    return this.http.get<PlatformSettings>(this.url);
  }

  /** The last free day as yyyy-mm-dd. Null ends the free period now. */
  setFreeUntil(date: string | null): Observable<PlatformSettings> {
    return this.http.patch<PlatformSettings>(this.url, { free_subscription_until: date });
  }
}
