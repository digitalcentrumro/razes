"use client";
import { createContext, useContext } from "react";

/** The active commons' county, so "Localitate" fields for members suggest the villages of that county. */
const CountyCtx = createContext<string | null>(null);

export function CommonsCountyProvider({ county, children }: { county: string | null; children: React.ReactNode }) {
  return <CountyCtx.Provider value={county}>{children}</CountyCtx.Provider>;
}

export const useCommonsCounty = () => useContext(CountyCtx);
