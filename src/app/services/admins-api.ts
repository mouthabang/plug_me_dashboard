import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { Page, User, UserStatus } from "./api.models";

export type AdminChanges = Pick<
  User,
  "first_name" | "last_name" | "email" | "phone_number"
>;

export interface ListAdmins {
  page: number;
  limit: number;
  search?: string;
}

@Service()
export class AdminsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}admins`;
  /** Admins are users: changes go through the users routes. */
  private readonly usersUrl = `${environment.apiUrl}users`;

  list({ page, limit, search }: ListAdmins): Observable<Page<User>> {
    return this.http.get<Page<User>>(this.url, {
      params: {
        page,
        limit,
        ...(search && { search }),
      },
    });
  }

  setStatus(id: string, status: UserStatus): Observable<User> {
    return this.http.patch<User>(`${this.usersUrl}/${id}`, { status });
  }

  update(id: string, changes: AdminChanges): Observable<User> {
    return this.http.patch<User>(`${this.usersUrl}/${id}`, changes);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.usersUrl}/${id}`);
  }
}
