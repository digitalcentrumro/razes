import { describe, expect, it } from "vitest";
import { clientIp, isCloudflare } from "@/lib/client-ip";

const h = (o: Record<string, string>) => new Headers(o);

describe("client IP behind Cloudflare and Railway", () => {
  it("knows Cloudflare's ranges, v4 and v6", () => {
    expect(isCloudflare("172.70.1.2")).toBe(true);
    expect(isCloudflare("104.23.255.1")).toBe(true);
    expect(isCloudflare("2a06:98c3::1")).toBe(true);
    expect(isCloudflare("2606:4700:10::6816:1")).toBe(true);
    expect(isCloudflare("::ffff:162.158.1.1")).toBe(true);
    expect(isCloudflare("86.120.1.1")).toBe(false);
    expect(isCloudflare("2a02:2f0e::1")).toBe(false);
    expect(isCloudflare("not-an-ip")).toBe(false);
  });
  it("normal visitors (through Cloudflare) are keyed by cf-connecting-ip, as before", () => {
    expect(clientIp(h({ "x-real-ip": "172.70.1.2", "cf-connecting-ip": "86.120.1.1" }), true)).toBe("86.120.1.1");
  });
  it("a direct caller cannot choose its IP by writing cf-connecting-ip", () => {
    expect(clientIp(h({ "x-real-ip": "45.1.2.3", "cf-connecting-ip": "1.1.1.1" }), true)).toBe("45.1.2.3");
    expect(clientIp(h({ "x-real-ip": "45.1.2.3", "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": "8.8.8.8" }), true)).toBe("45.1.2.3");
  });
  it("without Railway's header it behaves as before; locally it uses x-forwarded-for", () => {
    expect(clientIp(h({ "cf-connecting-ip": "86.120.1.1" }), true)).toBe("86.120.1.1");
    expect(clientIp(h({ "x-forwarded-for": "127.0.0.1, 10.0.0.1" }), false)).toBe("127.0.0.1");
    expect(clientIp(h({}), false)).toBe("local");
  });
});
