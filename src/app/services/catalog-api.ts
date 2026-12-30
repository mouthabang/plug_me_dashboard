import { HttpClient } from "@angular/common/http";
import { Service, inject } from "@angular/core";
import { Observable, forkJoin, map, of, switchMap } from "rxjs";
import { environment } from "../../environments/environment";
import {
  Category,
  CreateProviderDto,
  OfferedService,
  Page,
  Provider,
  ProviderDocument,
  ServiceInput,
  VerificationDecision,
  VerificationStatus,
} from "./api.models";

/** The most the API returns on one page. */
const MAX_LIMIT = 100;

/** Which providers to list, as the API's query takes it. */
export interface ProvidersFilter {
  verification_status?: VerificationStatus;
  /** Whether they sent their ID. */
  has_id_document?: boolean;
  /** Pending with their ID sent, or verified with documents sent since the last review. */
  needs_review?: true;
}

/** Categories, the services they offer, and the providers who work in them. */
@Service()
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  /** Every category, by name. */
  categories(): Observable<Category[]> {
    return this.all<Category>(`${this.api}categories`);
  }

  /** Every service of every category, by name. */
  services(): Observable<OfferedService[]> {
    return this.all<OfferedService>(`${this.api}services`);
  }

  addCategory(name: string): Observable<Category> {
    return this.http.post<Category>(`${this.api}categories`, { name });
  }

  /** Renames, disables or enables a category. */
  updateCategory(
    id: string,
    change: Partial<Pick<Category, "name" | "is_active">>,
  ): Observable<Category> {
    return this.http.patch<Category>(`${this.api}categories/${id}`, change);
  }

  addService(service: ServiceInput): Observable<OfferedService> {
    return this.http.post<OfferedService>(`${this.api}services`, service);
  }

  /** Edits, disables or enables a service. */
  updateService(
    id: string,
    change: Partial<ServiceInput & Pick<OfferedService, "is_active">>,
  ): Observable<OfferedService> {
    return this.http.patch<OfferedService>(`${this.api}services/${id}`, change);
  }

  /** Providers, the newest first; only those that the filter asks for, if given. */
  providers(
    page: number,
    limit: number,
    filter: ProvidersFilter = {},
  ): Observable<Page<Provider>> {
    return this.http.get<Page<Provider>>(`${this.api}providers`, {
      params: {
        page,
        limit,
        ...filter,
      },
    });
  }

  providerDocuments(providerId: string): Observable<ProviderDocument[]> {
    return this.http.get<ProviderDocument[]>(`${this.api}providers/${providerId}/documents`);
  }

  /** A document's file. Fetched with the admin's token: there is no public link. */
  providerDocumentFile(providerId: string, documentId: string): Observable<Blob> {
    return this.http.get(`${this.api}providers/${providerId}/documents/${documentId}/file`, {
      responseType: "blob",
    });
  }

  /** Approves or rejects a provider. They are texted the decision. */
  decideVerification(providerId: string, decision: VerificationDecision): Observable<Provider> {
    return this.http.patch<Provider>(`${this.api}providers/${providerId}/verification`, decision);
  }

  /** Moves a provider to another category, and so to its services. */
  setProviderCategory(id: string, categoryId: string): Observable<Provider> {
    return this.http.patch<Provider>(`${this.api}providers/${id}`, {
      category_id: categoryId,
    });
  }

  /** Creates a provider record for a user (admin only). */
  createProvider(dto: CreateProviderDto): Observable<Provider> {
    return this.http.post<Provider>(`${this.api}providers`, dto);
  }

  /** Updates the services a provider offers. */
  updateProviderServices(
    id: string,
    serviceIds: string[],
  ): Observable<Provider> {
    return this.http.patch<Provider>(`${this.api}providers/${id}`, {
      service_ids: serviceIds,
    });
  }

  /** Reads every page of a list. */
  private all<T>(url: string): Observable<T[]> {
    const page = (page: number) =>
      this.http.get<Page<T>>(url, { params: { page, limit: MAX_LIMIT } });

    return page(1).pipe(
      switchMap((first) => {
        const rest = Array.from({ length: first.meta.last_page - 1 }, (_, i) => page(i + 2));
        return rest.length
          ? forkJoin(rest).pipe(map((pages) => [first, ...pages].flatMap((p) => p.data)))
          : of(first.data);
      }),
    );
  }
}
