/**
 * The visitor's IP for rate limits (sign-in, 2FA, /m codes, demo, contact).
 *
 * razes.ro is served through Cloudflare, which puts the visitor in `cf-connecting-ip`. Anyone can also reach the Railway
 * origin directly and write that header themselves, so it is believed only when the connection really comes from
 * Cloudflare. Railway's edge replaces `x-real-ip` with the address that connected to it: a Cloudflare address for normal
 * traffic (then `cf-connecting-ip` is the visitor), the caller's own address for direct traffic (then that is the one
 * used, whatever the caller wrote). Visitors coming through Cloudflare see no difference.
 */

/** Cloudflare's published ranges (https://www.cloudflare.com/ips/). */
const CLOUDFLARE = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

/** An IPv4 or IPv6 address as a bigint plus its bit width; null when it is not an address. */
function parse(ip: string): { value: bigint; bits: 32 | 128 } | null {
  const s = ip.trim().replace(/^\[|\]$/g, "");
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    if (parts.some((p) => p > 255)) return null;
    return { value: parts.reduce((a, p) => (a << 8n) | BigInt(p), 0n), bits: 32 };
  }
  // IPv4-mapped IPv6 (::ffff:1.2.3.4) is the IPv4 address.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(s);
  if (mapped) return parse(mapped[1]);
  if (!/^[0-9a-f:]+$/i.test(s) || !s.includes(":")) return null;
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.some((g) => g.length === 0 || g.length > 4)) return null;
  return { value: groups.reduce((a, g) => (a << 16n) | BigInt(Number.parseInt(g, 16)), 0n), bits: 128 };
}

function inRange(ip: string, cidr: string): boolean {
  const [base, len] = cidr.split("/");
  const a = parse(ip);
  const b = parse(base);
  if (!a || !b || a.bits !== b.bits) return false;
  const shift = BigInt(a.bits - Number(len));
  return a.value >> shift === b.value >> shift;
}

export function isCloudflare(ip: string | null | undefined): boolean {
  return !!ip && CLOUDFLARE.some((c) => inRange(ip, c));
}

type HeaderLike = { get(name: string): string | null };

/**
 * Production: `cf-connecting-ip` when Railway says the connection came from Cloudflare, else Railway's `x-real-ip`.
 * Locally (no Railway edge): `x-forwarded-for`, then "local".
 */
export function clientIp(h: HeaderLike, production: boolean): string {
  const real = h.get("x-real-ip")?.trim() || null;
  if (production && real) {
    const cf = h.get("cf-connecting-ip")?.trim();
    return isCloudflare(real) && cf && parse(cf) ? cf : real;
  }
  return h.get("cf-connecting-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || real || "local";
}

/** Set by the proxy on every request it handles, after removing whatever the caller sent under this name. */
export const CLIENT_IP_HEADER = "x-razes-client-ip";
