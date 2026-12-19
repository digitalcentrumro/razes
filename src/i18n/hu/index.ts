import { account } from "./account";
import { assemblies } from "./assemblies";
import { contact } from "./contact";
import { core } from "./core";
import { deletion } from "./deletion";
import { demo } from "./demo";
import { distributions } from "./distributions";
import { documents } from "./documents";
import { egalApp } from "./egal-app";
import { egalCore } from "./egal-core";
import { egalPrint } from "./egal-print";
import { exportHu } from "./export";
import { governance } from "./governance";
import { launchAudit } from "./launch-audit";
import { memberImport } from "./member-import";
import { mobile } from "./mobile";
import { onboarding } from "./onboarding";
import { reports } from "./reports";
import { shared } from "./shared";
import { statuteFields } from "./statute-fields";
import { teamInvites } from "./team-invites";
import { ux } from "./ux";

/** Hungarian translations, split per area. Keys are the Romanian source strings; checked by `pnpm i18n:check`. */
export const hu: Record<string, string> = {
  ...core,
  ...shared,
  ...assemblies,
  ...governance,
  ...documents,
  ...exportHu,
  ...distributions,
  ...account,
  ...demo,
  ...egalCore,
  ...egalApp,
  ...egalPrint,
  ...mobile,
  ...deletion,
  ...ux,
  ...launchAudit,
  ...reports,
  ...contact,
  ...onboarding,
  ...teamInvites,
  ...memberImport,
  ...statuteFields,
};
