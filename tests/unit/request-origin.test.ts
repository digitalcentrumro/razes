import { describe, expect, it } from "vitest";
import { requestOrigins } from "@/lib/request-origin";

const req = (headers: Record<string, string>) => new Request("http://placeholder/api/auth/sign-in/email", { headers });

describe("requestOrigins", () => {
  it("trusts the address the request was sent to, over http and https", () => {
    expect(requestOrigins(req({ host: "localhost:4600" }))).toEqual(["http://localhost:4600", "https://localhost:4600"]);
  });

  it("adds the address a proxy forwarded", () => {
    expect(requestOrigins(req({ host: "app:3000", "x-forwarded-host": "obste.example.ro" }))).toEqual([
      "http://app:3000",
      "https://app:3000",
      "http://obste.example.ro",
      "https://obste.example.ro",
    ]);
  });

  it("ignores malformed hosts and a missing request", () => {
    expect(requestOrigins(req({ host: "localhost:4600", "x-forwarded-host": "evil.ro/path" }))).toEqual(["http://localhost:4600", "https://localhost:4600"]);
    expect(requestOrigins(undefined)).toEqual([]);
  });
});
