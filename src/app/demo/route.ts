import { auth } from "@/server/auth";
import { bootstrap, demoVisitor } from "@/server/bootstrap";
import { readonlyDemo } from "@/server/demo-mode";

/**
 * The door of the public demo: signs the visitor in as the read-only colleague of the example commons and opens the app
 * (with the guided tour the first time). Exists only with DEMO_READONLY=true.
 */
export async function GET(req: Request) {
  if (!readonlyDemo) return new Response(null, { status: 404 });
  await bootstrap();
  const c = demoVisitor.credentials;
  if (!c) return new Response("Demo-ul pornește. Reîncercați peste câteva secunde.", { status: 503 });
  const next = new URL(req.url).searchParams.get("next");
  const safeNext = next && /^\/(?!\/)[^\\]*$/.test(next) ? next : "/app?tur=1";
  const signed = await auth.api.signInEmail({ body: { email: c.email, password: c.password }, headers: req.headers, asResponse: true });
  const res = new Response(null, { status: 307, headers: { Location: safeNext, "Cache-Control": "no-store" } });
  for (const cookie of signed.headers.getSetCookie()) res.headers.append("Set-Cookie", cookie);
  return res;
}
