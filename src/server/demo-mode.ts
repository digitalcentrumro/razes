/**
 * DEMO_READONLY=true turns an installation into the public demo (demo.razes.ro): the example commons are loaded into an
 * in-memory database at every start, visitors enter without an account as a read-only colleague, and nothing can be
 * changed or stored. Never set it on a real installation.
 */
export const readonlyDemo = process.env.DEMO_READONLY === "true";

/** Where the demo sends visitors who want Răzeș for their own commons. */
export const DEMO_INSTALL_URL = "https://razes.ro";
