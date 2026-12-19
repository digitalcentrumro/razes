import "server-only";
import { networkInterfaces } from "node:os";
import { version } from "../../package.json";
import { backupStatus } from "./backup/local";
import { dbHolder } from "./db";
import { dataDir, signupOpen } from "./instance";

/** The addresses other computers on the same network can use to open this installation. */
function lanAddresses(port: string) {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces()))
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(`http://${a.address}:${port}`);
  return out;
}

/** Everything Contul meu → Instalare shows to the installation's administrator. */
export async function installationInfo() {
  const port = process.env.PORT || "3000";
  // The Windows launcher and Docker set HOSTNAME: 127.0.0.1 = only this computer, 0.0.0.0 = the local network too.
  const host = process.env.HOSTNAME || "0.0.0.0";
  const local = host === "127.0.0.1" || host === "localhost";
  return {
    version,
    dataDir,
    database: dbHolder.kind,
    signupOpen: await signupOpen(),
    backup: await backupStatus(),
    network: { local, addresses: local ? [] : lanAddresses(port) },
    updateCheck: process.env.RAZES_UPDATE_CHECK !== "off",
    windows: process.env.RAZES_INSTALLER === "windows",
  };
}
export type InstallationInfo = Awaited<ReturnType<typeof installationInfo>>;

/** "1.2.10" > "1.2.9": numeric comparison, ignoring a leading "v". */
export function newerVersion(latest: string, current: string) {
  const parts = (v: string) =>
    v
      .replace(/^v/, "")
      .split(/[.-]/)
      .map((x) => Number.parseInt(x, 10) || 0);
  const a = parts(latest);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}
