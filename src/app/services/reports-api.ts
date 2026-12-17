import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { Page, ProblemReport, ReportStatus } from "./api.models";

@Service()
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}reports`;

  /** Open reports first, then the newest. */
  list(query: {
    page: number;
    limit: number;
    status?: ReportStatus;
  }): Observable<Page<ProblemReport>> {
    const { status, ...paging } = query;
    return this.http.get<Page<ProblemReport>>(this.url, {
      params: status ? { ...paging, status } : paging,
    });
  }

  resolve(id: string): Observable<ProblemReport> {
    return this.http.patch<ProblemReport>(`${this.url}/${id}/resolve`, {});
  }
}
