import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable } from "rxjs";
import { environment } from "../../environments/environment";
import {
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
  PaymentsPage,
} from "./api.models";

export interface ListPayments {
  page: number;
  limit: number;
  purpose?: PaymentPurpose | "";
  status?: PaymentStatus | "";
  method?: PaymentMethod | "";
  /** Part of the payer's name or number, the booking reference or the transaction id. */
  q?: string;
  /** ISO 8601. */
  from?: string;
  to?: string;
}

/** Every payment made through PlugMe: booking fees and subscriptions. */
@Service()
export class PaymentsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}payments/all`;

  list(query: ListPayments): Observable<PaymentsPage> {
    const params: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") params[key] = value;
    }
    return this.http.get<PaymentsPage>(this.url, { params });
  }
}
