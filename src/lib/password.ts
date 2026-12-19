import { createHash } from "node:crypto";

/**
 * Have I Been Pwned "range" check (k-anonymity): only the first 5 hex chars of the password's SHA-1 leave the server.
 * Fails OPEN: if the service is slow or down (an installation without internet), sign-up is not blocked (the length
 * rule still applies). PASSWORD_BREACH_CHECK=off skips it entirely.
 */
export async function isPasswordBreached(password: string, timeoutMs = 3000): Promise<boolean> {
  if (process.env.PASSWORD_BREACH_CHECK === "off") return false;
  try {
    const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { "Add-Padding": "true", "User-Agent": "Razes password check" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return false;
    return breachCount(await res.text(), hash.slice(5)) > 0;
  } catch {
    return false;
  }
}

/** Parses the range response ("SUFFIX:COUNT" per line); padding entries have count 0. */
export function breachCount(body: string, suffix: string): number {
  const want = suffix.toUpperCase();
  for (const line of body.split(/\r?\n/)) {
    const [s, n] = line.trim().split(":");
    if (s?.toUpperCase() === want) return Number(n) || 0;
  }
  return 0;
}
