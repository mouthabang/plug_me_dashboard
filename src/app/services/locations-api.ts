import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable, map } from "rxjs";
import { environment } from "../../environments/environment";

/** A place in Lesotho, from `GET locations`. A few have no coordinates yet. */
export interface LesothoLocation {
  id: string;
  name: string;
  type: string;
  display_name: string;
  latitude: number | null;
  longitude: number | null;
}

/** The places in Lesotho that addresses are picked from. */
@Service()
export class LocationsApi {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  /** The places whose name or full name contains `q`, closest name first. */
  search(q: string, limit = 50): Observable<LesothoLocation[]> {
    return this.http
      .get<{ data: LesothoLocation[] }>(`${this.api}locations`, { params: { q, limit } })
      .pipe(map((page) => page.data));
  }
}
