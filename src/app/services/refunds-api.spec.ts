import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../environments/environment";
import { RefundsApi } from "./refunds-api";

describe("RefundsApi", () => {
  let api: RefundsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RefundsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("asks the gateway to send a refund", () => {
    api.send("p1").subscribe();
    const request = http.expectOne(`${environment.apiUrl}payments/p1/refund/send`);
    expect(request.request.method).toBe("POST");
    request.flush({});
  });

  it("still marks a refund as sent by hand", () => {
    api.markRefunded("p1").subscribe();
    const request = http.expectOne(`${environment.apiUrl}payments/p1/refund`);
    expect(request.request.method).toBe("PATCH");
    request.flush({});
  });
});
