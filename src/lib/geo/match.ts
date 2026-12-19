import { normalizeSearch } from "@/lib/search";
import { COUNTIES } from "./counties";

/** The county a free-text value names ("Mureș", "jud. Mures", "Județul Mureș", "Municipiul București"), or null. */
export function countyByName(value: string | null | undefined) {
  const v = normalizeSearch(value)
    .replace(/^(judetul|jud\.?|municipiul|mun\.?)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!v) return null;
  return COUNTIES.find((c) => normalizeSearch(c.name).replace(/[^a-z0-9]+/g, " ") === v) ?? null;
}

export type Place = { name: string; of: string };

/** Places whose name (or commune) contains the query, names that start with it first; at most `limit`. */
export function searchPlaces(places: readonly Place[], query: string, limit = 60): Place[] {
  const q = normalizeSearch(query);
  if (!q) return places.slice(0, limit);
  const starts: Place[] = [];
  const contains: Place[] = [];
  for (const p of places) {
    const n = normalizeSearch(p.name);
    if (n.startsWith(q)) starts.push(p);
    else if (n.includes(q) || normalizeSearch(p.of).includes(q)) contains.push(p);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}
