import type { Locale } from "@/i18n/config";

/** Shared by the server page (obste-noua) and the client profile form. */
export type ProfileValues = {
  name: string;
  legalName: string;
  kind: "composesorat" | "obste" | "urbarial" | "pasune" | "alta";
  cif: string;
  county: string;
  locality: string;
  registryInfo: string;
  /** Optional: the ocol silvic that manages the commons' forest (free text). */
  forestOffice?: string;
  /** "shares": composesorate / obști pe cote. "egalitarian": obști devălmașe, one equal right per member. */
  registerMode: "shares" | "egalitarian";
  shareUnit: string;
  shareDecimals: number;
  votingMode: "equal" | "weighted";
  quorumBasis: "members" | "shares";
  quorumPct: number;
  secondCallQuorumPct: number;
};

export const emptyProfile: ProfileValues = {
  name: "",
  legalName: "",
  kind: "composesorat",
  cif: "",
  county: "",
  locality: "",
  registryInfo: "",
  registerMode: "shares",
  shareUnit: "stânjeni",
  shareDecimals: 2,
  votingMode: "weighted",
  quorumBasis: "shares",
  quorumPct: 51,
  secondCallQuorumPct: 0,
};

/** Unit suggestions in the language the board works in; the stored value stays free text. */
export const UNITS: Record<Locale, string[]> = {
  ro: ["stânjeni", "ha", "drepturi", "părți", "ari", "jugăre"],
  hu: ["öl", "arányjog", "arányrész", "hold", "ha", "négyszögöl"],
};

/** Unit shown for an egalitarian commons, where each member holds one right. */
export const EGAL_UNIT_NAME: Record<Locale, string> = { ro: "drepturi", hu: "jog" };

/** Empty profile with the default share unit for the UI language. */
export function emptyProfileFor(locale: Locale): ProfileValues {
  return { ...emptyProfile, shareUnit: UNITS[locale][0] };
}

/** The fixed rules of a register mode: egalitarian commons vote one member – one vote and count quorum on people. */
export function applyRegisterMode(v: ProfileValues, mode: ProfileValues["registerMode"], locale: Locale): ProfileValues {
  if (mode === "egalitarian")
    return {
      ...v,
      registerMode: mode,
      votingMode: "equal",
      quorumBasis: "members",
      shareDecimals: 0,
      shareUnit: EGAL_UNIT_NAME[locale],
      kind: v.kind === "composesorat" ? "obste" : v.kind,
    };
  return { ...v, registerMode: mode, votingMode: "weighted", quorumBasis: "shares", shareDecimals: 2, shareUnit: UNITS[locale][0] };
}
