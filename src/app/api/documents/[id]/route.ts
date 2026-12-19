import { opensInline } from "@/lib/documents";
import { readDocument } from "@/server/documents";
import { orgContext } from "@/server/session";

/**
 * Open (PDF, images) or download a document of the active commons; anyone in its team may, like the rest of the register.
 * The proxy adds the strict API Content-Security-Policy (nothing can run or load from the file).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await orgContext();
  const { id } = await params;
  if (!ctx || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const d = await readDocument(ctx.orgId, id);
  if (!d) return new Response("Not found", { status: 404 });
  const inline = opensInline(d.mime) && !new URL(req.url).searchParams.has("descarca");
  return new Response(new Uint8Array(d.data), {
    headers: {
      "Content-Type": inline ? d.mime : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
