// Turns `pnpm build` into a self-contained folder that runs with plain Node (no node_modules to install):
//
//   pnpm build && node scripts/package.mjs            → dist/razes/  (server.js, .next/, public/, drizzle/, node_modules/)
//
// Used by the Docker image and the Windows installer (packaging/windows). Symlinks (pnpm) are copied as real files,
// so the folder can be zipped, copied to another computer or packed by Inno Setup.
import { cpSync, existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const out = path.resolve(process.argv[2] || path.join(root, "dist", "razes"));
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error('Run `pnpm build` first (next.config.ts has output: "standalone").');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(standalone, out, { recursive: true, dereference: true });
cpSync(path.join(root, ".next", "static"), path.join(out, ".next", "static"), { recursive: true });
// Turbopack loads server-external packages (PGlite, postgres…) under hashed names from .next/node_modules, links to the
// real packages; the standalone output does not always carry them (on Linux it does not), so they are copied as files.
const hashed = path.join(root, ".next", "node_modules");
if (existsSync(hashed)) cpSync(hashed, path.join(out, ".next", "node_modules"), { recursive: true, dereference: true });
// Wherever a build put them, every hashed name the server code asks for ("@electric-sql/pglite-7966c149…") must resolve:
// a missing one gets a copy of the real package in node_modules.
const wanted = new Set();
(function scan(d) {
  for (const f of readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) scan(p);
    else if (f.name.endsWith(".js"))
      for (const m of readFileSync(p, "utf8").matchAll(/"((?:@[\w.-]+\/)?[\w.-]+)-([0-9a-f]{16})"/g)) wanted.add(`${m[1]}\n${m[2]}`);
  }
})(path.join(out, ".next", "server"));
for (const w of wanted) {
  const [base, hash] = w.split("\n");
  const name = `${base}-${hash}`;
  const found = [path.join(out, ".next", "node_modules", name), path.join(out, "node_modules", name)].some((p) => existsSync(p));
  const real = [path.join(out, "node_modules", base), path.join(root, "node_modules", base)].find((p) => existsSync(path.join(p, "package.json")));
  if (!found && real) cpSync(real, path.join(out, "node_modules", name), { recursive: true, dereference: true });
  if (!found && !real) console.warn(`warning: ${name} is required by the server but ${base} is not installed`);
}
cpSync(path.join(root, "public"), path.join(out, "public"), { recursive: true });
cpSync(path.join(root, "drizzle"), path.join(out, "drizzle"), { recursive: true });

// The tracer copies the whole project because of paths built at runtime; none of it is needed to run.
const keep = new Set([".next", "node_modules", "public", "drizzle", "server.js", "package.json"]);
for (const name of readdirSync(out)) if (!keep.has(name)) rmSync(path.join(out, name), { recursive: true, force: true });
for (const name of ["LICENSE"]) if (existsSync(path.join(root, name))) cpSync(path.join(root, name), path.join(out, name));
// No links may stay: one pointing into the build folder (e.g. /src/node_modules/… in the Docker build stage, or a
// hashed package's link) is dangling once the folder is copied elsewhere. Each is replaced by the files it points to.
(function materialize(d) {
  for (const f of readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isSymbolicLink()) {
      const target = existsSync(p) ? realpathSync(p) : null;
      rmSync(p, { recursive: true, force: true });
      if (target) cpSync(target, p, { recursive: true, dereference: true });
      else console.warn(`warning: removed a dangling link ${path.relative(out, p)}`);
      if (target && lstatSync(p).isDirectory()) materialize(p);
    } else if (f.isDirectory()) materialize(p);
  }
})(out);
// Every hashed package the server asks for must now be there as real files, or the build fails here, not in production.
const missing = [...wanted]
  .map((w) => w.replace("\n", "-"))
  .filter((n) => ![path.join(out, ".next", "node_modules", n), path.join(out, "node_modules", n)].some((p) => existsSync(path.join(p, "package.json"))));
if (missing.length) {
  console.error(`Missing packages the server loads: ${missing.join(", ")}`);
  process.exit(1);
}
// The two commands an administrator may need on the server: a temporary password and restoring a backup.
for (const name of ["reset-password.mjs", "restore-backup.mjs"]) cpSync(path.join(root, "scripts", name), path.join(out, "scripts", name));

let bytes = 0;
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = path.join(d, f);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else bytes += s.size;
  }
})(out);
console.log(`Răzeș packaged in ${out} (${Math.round(bytes / 1024 / 1024)} MB). Start: node server.js (PORT, HOSTNAME, RAZES_DATA_DIR).`);
