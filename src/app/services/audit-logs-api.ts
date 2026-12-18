import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { AuditLog, Page } from "./api.models";

export interface ListAuditLogs {
  page: number;
  limit: number;
  /** Part of the admin's name or email. */
  search?: string;
  action?: string;
  succeeded?: boolean;
  /** ISO 8601. */
  from?: string;
  to?: string;
}

@Service()
export class AuditLogsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}audit-logs`;

  list(query: ListAuditLogs): Observable<Page<AuditLog>> {
    const params: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") params[key] = value;
    }
    return this.http.get<Page<AuditLog>>(this.url, { params });
  }

  /** Every action recorded so far, by name: what the logs can be filtered by. */
  actions(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/actions`);
  }
}
