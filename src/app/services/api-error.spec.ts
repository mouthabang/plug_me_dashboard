import { HttpErrorResponse } from "@angular/common/http";
import { apiErrorMessage } from "./api-error";

describe("apiErrorMessage", () => {
  const tooMany = (error: unknown) => new HttpErrorResponse({ status: 429, error });

  it("says how long to wait when the API does", () => {
    const message = "Too many wrong codes. Try again in 15 minutes.";
    expect(apiErrorMessage(tooMany({ code: "account_locked", message }))).toBe(message);
  });

  it("says to wait when a 429 comes from something else, such as a proxy", () => {
    expect(apiErrorMessage(tooMany("<html>"))).toBe(
      "Too many attempts. Please wait a while.",
    );
    expect(apiErrorMessage(tooMany(null))).toContain("Please wait a while");
  });
});
