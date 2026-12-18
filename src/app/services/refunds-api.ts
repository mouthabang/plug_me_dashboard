import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import { RefundDue } from "./api.models";

@Service()
export class RefundsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}payments`;

  /** Booking fees to send back to clients, the longest waiting first. */
  list(): Observable<RefundDue[]> {
    return this.http.get<RefundDue[]>(`${this.url}/refunds-due`);
  }

  /**
   * Asks the Mobile Money gateway to send the fee back to the number that paid it.
   * The answer comes back pending; the gateway confirms later.
   */
  send(id: string): Observable<RefundDue> {
    return this.http.post<RefundDue>(`${this.url}/${id}/refund/send`, {});
  }

  /** Records that the fee was sent back by hand, outside PlugMe. It moves no money. */
  markRefunded(id: string): Observable<RefundDue> {
    return this.http.patch<RefundDue>(`${this.url}/${id}/refund`, {});
  }
}
