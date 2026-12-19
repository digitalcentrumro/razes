export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Static generation runs in many parallel workers: never migrate/seed there (PGlite is single-process).
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { bootstrap } = await import("./server/bootstrap");
  await bootstrap();
}
