/**
 * Temporary passwords given by an administrator: easy to read aloud or type from a phone (no 0/O, 1/l/I), long enough
 * to be safe for the few minutes until the person chooses their own. Three groups of four, e.g. "kx7m-3vqa-pw9e".
 */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function temporaryPassword(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(12);
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12)].map((g) => g.join("")).join("-");
}
