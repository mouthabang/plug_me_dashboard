import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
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
}
