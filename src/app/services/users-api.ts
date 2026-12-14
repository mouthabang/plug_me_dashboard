import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable, map } from "rxjs";
import { environment } from "../../environments/environment";
import { Page, RoleName, User, UserStatus } from "./api.models";

export interface ListUsers {
  page: number;
  limit: number;
  role?: RoleName;
  search?: string;
}

@Service()
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}users`;

  list({ page, limit, role, search }: ListUsers): Observable<Page<User>> {
    return this.http.get<Page<User>>(this.url, {
      params: {
        page,
        limit,
        ...(role && { role }),
        ...(search && { search }),
      },
    });
  }

  setStatus(id: string, status: UserStatus): Observable<User> {
    return this.http.patch<User>(`${this.url}/${id}`, { status });
  }


  /** Lists provider-role users without provider records. For the dashboard to create providers. */
  listProvidersWithoutRecords(): Observable<User[]> {
    return this.http
      .get<Page<User>>(this.url, {
        params: { role: "provider", without_provider: true, page: 1, limit: 100 },
      })
      .pipe(map((page) => page.data));
  }
}
