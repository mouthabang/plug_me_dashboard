import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../environments/environment";
import { LesothoLocation, LocationsApi } from "./locations-api";

describe("LocationsApi", () => {
  let api: LocationsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(LocationsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("searches places by the typed text and answers with the page's places", () => {
    const place: LesothoLocation = {
      id: "l1",
      name: "Katlehong",
      type: "Village",
      display_name: "Katlehong, Maseru Central, Maseru",
      latitude: -29.329578,
      longitude: 27.48854,
    };
    let found: LesothoLocation[] = [];
    api.search("katle").subscribe((places) => (found = places));

    const request = http.expectOne(
      (req) => req.url === `${environment.apiUrl}locations`,
    );
    expect(request.request.method).toBe("GET");
    expect(request.request.params.get("q")).toBe("katle");
    expect(request.request.params.get("limit")).toBe("50");
    request.flush({ data: [place], meta: { total: 1, page: 1, limit: 50, last_page: 1 } });
    expect(found).toEqual([place]);
  });
});
