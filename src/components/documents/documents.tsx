"use client";
import {
  DotsThreeIcon,
  DownloadSimpleIcon,
  FileImageIcon,
  FilePdfIcon,
  FileTextIcon,
  PencilSimpleIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ConfirmAction } from "@/components/app/confirm-action";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { SuggestInput } from "@/components/ui/suggest-input";
import { useLocale, useT } from "@/i18n/client";
import {
  DOC_ACCEPT,
  DOC_KINDS,
  DOC_MAX_FILE,
  DOC_TYPES,
  type DocKind,
  docKindLabel,
  docKindOf,
  extOf,
  formatBytes,
  opensInline,
  titleFromFileName,
} from "@/lib/documents";
import { fmtDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { deleteDocumentAction, updateDocumentAction } from "@/server/actions/documents";

export type DocItem = {
  id: string;
  title: string;
  kind: string;
  docNumber: string | null;
  docDate: string | null;
  fileName: string;
  mime: string;
  size: number;
  createdAt: string;
  commonerId: string | null;
  commonerName: string | null;
  registryNo: number | null;
  mutationId: string | null;
  mutationSummary: string | null;
  assemblyId: string | null;
  assemblyTitle: string | null;
  uploaderName: string | null;
};
export type MemberOpt = { id: string; name: string; registryNo: number };
export type AssemblyOpt = { id: string; title: string };
export type MutationOpt = { id: string; label: string };

const selectCls = "h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]";

/**
 * Demo only: what a visitor "uploads" stays in this browser tab. The file is read through an object URL and never sent
 * to the server (which refuses demo uploads anyway); it is gone on reload. Shared by the upload dialog and the lists.
 */
type LocalDoc = DocItem & { url: string };
let localDocs: LocalDoc[] = [];
const localListeners = new Set<() => void>();
const noLocal: LocalDoc[] = [];
const localStore = {
  subscribe(l: () => void) {
    localListeners.add(l);
    return () => void localListeners.delete(l);
  },
  get: () => localDocs,
  add(d: LocalDoc) {
    localDocs = [d, ...localDocs];
    for (const l of localListeners) l();
  },
  remove(id: string) {
    const d = localDocs.find((x) => x.id === id);
    if (d) URL.revokeObjectURL(d.url);
    localDocs = localDocs.filter((x) => x.id !== id);
    for (const l of localListeners) l();
  },
};
const useLocalDocs = () => useSyncExternalStore(localStore.subscribe, localStore.get, () => noLocal);

type Form = { title: string; kind: DocKind; docNumber: string; docDate: string; member: string; assemblyId: string; mutationId: string };

/** Title, kind, number, date and links: the same fields when uploading and when correcting a document. */
function MetaFields({
  v,
  set,
  members,
  assemblies,
  mutations,
  lockMember,
  lockAssembly,
  idp,
}: {
  v: Form;
  set: (patch: Partial<Form>) => void;
  members: MemberOpt[];
  assemblies: AssemblyOpt[];
  mutations: MutationOpt[];
  lockMember?: boolean;
  lockAssembly?: boolean;
  idp: string;
}) {
  const t = useT();
  return (
    <>
      <Field
        label={t("Titlu")}
        id={`${idp}-t`}
        required
        value={v.title}
        onChange={(x) => set({ title: x })}
        placeholder={t("ex. Certificat de moștenitor după Pop Ion")}
      />
      <div className="grid grid-cols-[minmax(0,1fr)_9rem_11rem] gap-3 mobile:grid-cols-2 mobile:[&>:first-child]:col-span-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idp}-k`}>{t("Tipul documentului")}</Label>
          <select id={`${idp}-k`} value={v.kind} onChange={(e) => set({ kind: e.target.value as DocKind })} className={selectCls}>
            {DOC_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(docKindLabel[k])}
              </option>
            ))}
          </select>
        </div>
        <Field label={t("Număr (opțional)")} id={`${idp}-n`} value={v.docNumber} onChange={(x) => set({ docNumber: x })} />
        <Field label={t("Data actului")} id={`${idp}-d`} type="date" value={v.docDate} onChange={(x) => set({ docDate: x })} />
      </div>
      {((!lockMember && members.length > 0) || mutations.length > 0) && (
        <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
          {!lockMember && members.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-m`}>{t("Membrul (opțional)")}</Label>
              <SuggestInput
                id={`${idp}-m`}
                value={v.member}
                onChange={(x) => set({ member: x })}
                suggestions={members.map((m) => ({ value: m.name, hint: t("nr. {n}", { n: m.registryNo }) }))}
                placeholder={t("Numele membrului")}
              />
            </div>
          )}
          {mutations.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor={`${idp}-mu`}>{t("Schimbarea din registru (opțional)")}</Label>
              <select id={`${idp}-mu`} value={v.mutationId} onChange={(e) => set({ mutationId: e.target.value })} className={selectCls}>
                <option value="">{t("— niciuna —")}</option>
                {mutations.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      {!lockAssembly && assemblies.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idp}-a`}>{t("Adunarea generală (opțional)")}</Label>
          <select id={`${idp}-a`} value={v.assemblyId} onChange={(e) => set({ assemblyId: e.target.value })} className={selectCls}>
            <option value="">{t("— niciuna —")}</option>
            {assemblies.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );
}

/** "Încarcă un document": pick or drop a file, describe it, link it; it goes to the commons' archive. */
export function UploadDocument({
  members = [],
  assemblies = [],
  mutations = [],
  commonerId,
  assemblyId,
  defaultKind = "other",
  label,
  variant = "default",
  free,
  demo = false,
}: {
  members?: MemberOpt[];
  assemblies?: AssemblyOpt[];
  mutations?: MutationOpt[];
  /** Fixed link: uploading from a member's page or an assembly. */
  commonerId?: string;
  assemblyId?: string;
  defaultKind?: DocKind;
  label?: string;
  variant?: "default" | "outline";
  /** Bytes still free in the archive, to refuse a file that does not fit before sending it. */
  free?: number;
  /** A demo: the file stays in this browser and is never sent. */
  demo?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [pending, start] = useTransition();
  const empty: Form = { title: "", kind: defaultKind, docNumber: "", docDate: "", member: "", assemblyId: "", mutationId: "" };
  const [v, setV] = useState<Form>(empty);
  const set = (patch: Partial<Form>) => setV((x) => ({ ...x, ...patch }));
  function pick(f: File | undefined) {
    if (!f) return;
    if (!DOC_TYPES[extOf(f.name)]) return void showError(t("Se pot încărca PDF, imagini (JPG, PNG, WEBP, HEIC) și fișiere Word sau Excel."));
    if (f.size > DOC_MAX_FILE) return void showError(t("Fișierul are peste 15 MB. Scanați-l la o rezoluție mai mică."));
    if (free !== undefined && f.size > free)
      return void showError(
        t("Arhiva obștii a ajuns la limita stabilită pentru această instalare. Ștergeți documente vechi sau cereți administratorului să o mărească."),
      );
    // A title still as it was filled in from the previous file follows the new file; one typed by hand stays.
    const auto = !v.title || (file && v.title === titleFromFileName(file.name));
    setFile(f);
    if (auto) setV((x) => ({ ...x, title: titleFromFileName(f.name) }));
  }
  function reset() {
    setFile(null);
    setV(empty);
    if (input.current) input.current.value = "";
  }
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <UploadSimpleIcon /> {label ?? t("Încarcă un document")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent className="sm:max-w-[40rem]">
          <DialogHeader>
            <DialogTitle>{t("Încarcă un document")}</DialogTitle>
            <DialogDescription>
              {demo
                ? t("Încercați încărcarea: în demo, fișierul rămâne doar în acest browser, nu se trimite pe server și dispare la reîncărcarea paginii.")
                : t("PDF, fotografie sau fișier Word/Excel, de cel mult 15 MB. Îl vede doar echipa obștii.")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!file) return void showError(t("Alegeți un fișier."));
              const member = commonerId ?? members.find((m) => m.name === v.member.trim())?.id ?? "";
              if (!commonerId && v.member.trim() && !member) return void showError(t("Alegeți membrul din listă sau lăsați câmpul gol."));
              if (demo) {
                const aId = assemblyId ?? v.assemblyId;
                localStore.add({
                  id: `local-${crypto.randomUUID()}`,
                  title: v.title.trim() || titleFromFileName(file.name),
                  kind: v.kind,
                  docNumber: v.docNumber.trim() || null,
                  docDate: v.docDate || null,
                  fileName: file.name,
                  mime: DOC_TYPES[extOf(file.name)] ?? file.type,
                  size: file.size,
                  createdAt: new Date().toISOString(),
                  commonerId: member || null,
                  commonerName: members.find((m) => m.id === member)?.name ?? null,
                  registryNo: null,
                  mutationId: v.mutationId || null,
                  mutationSummary: mutations.find((m) => m.id === v.mutationId)?.label ?? null,
                  assemblyId: aId || null,
                  assemblyTitle: assemblies.find((a) => a.id === aId)?.title ?? null,
                  uploaderName: null,
                  url: URL.createObjectURL(file),
                });
                toast.success(t("Documentul apare în listă doar în acest browser: în demo nu se trimite pe server și dispare la reîncărcarea paginii."));
                setOpen(false);
                reset();
                return;
              }
              start(async () => {
                const fd = new FormData();
                fd.set("file", file);
                fd.set("title", v.title);
                fd.set("kind", v.kind);
                fd.set("docNumber", v.docNumber);
                fd.set("docDate", v.docDate);
                fd.set("commonerId", member);
                fd.set("mutationId", v.mutationId);
                fd.set("assemblyId", assemblyId ?? v.assemblyId);
                const res = await fetch("/api/documents", { method: "POST", body: fd }).catch(() => null);
                const r = res ? ((await res.json().catch(() => null)) as { ok: boolean; error?: string } | null) : null;
                if (!r?.ok) return void showError(r?.error ?? t("Fișierul nu a putut fi încărcat. Verificați conexiunea și încercați din nou."));
                toast.success(t("Documentul a fost adăugat în arhivă."));
                setOpen(false);
                reset();
                router.refresh();
              });
            }}
          >
            <label
              htmlFor="doc-file"
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                pick(e.dataTransfer.files[0]);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-input px-4 py-6 text-center transition-colors hover:border-brand",
                drag && "border-brand bg-brand-soft",
              )}
            >
              <UploadSimpleIcon className="size-6 text-brand" />
              {file ? (
                <>
                  <span className="font-medium wrap-anywhere">{file.name}</span>
                  <span className="text-base text-muted-foreground">
                    {formatBytes(file.size, locale)} · {t("alegeți alt fișier")}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-medium">{t("Alegeți fișierul sau trageți-l aici")}</span>
                  <span className="text-base text-muted-foreground">{t("PDF, JPG, PNG, WEBP, HEIC, Word, Excel")}</span>
                </>
              )}
              <input id="doc-file" ref={input} type="file" accept={DOC_ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
            <MetaFields
              v={v}
              set={set}
              members={members}
              assemblies={assemblies}
              mutations={mutations}
              lockMember={!!commonerId}
              lockAssembly={!!assemblyId}
              idp="up"
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending || !file}>
                {pending ? t("Se încarcă…") : t("Adaugă în arhivă")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

const Icon = ({ mime }: { mime: string }) =>
  mime === "application/pdf" ? (
    <FilePdfIcon className="size-6 text-[oklch(0.55_0.15_25)]" />
  ) : mime.startsWith("image/") ? (
    <FileImageIcon className="size-6 text-brand" />
  ) : (
    <FileTextIcon className="size-6 text-muted-foreground" />
  );

/** The archive as a list: open, download, correct, delete. `hide` leaves out a link the page already shows. */
export function DocumentList({
  docs,
  canEdit,
  members = [],
  assemblies = [],
  hide = {},
  empty,
  local,
}: {
  docs: DocItem[];
  canEdit: boolean;
  members?: MemberOpt[];
  assemblies?: AssemblyOpt[];
  hide?: { member?: boolean; assembly?: boolean };
  empty?: string;
  /** Demo: also show the documents tried in this browser, those of this member or assembly ({} = all). */
  local?: { commonerId?: string; assemblyId?: string };
}) {
  const t = useT();
  const locale = useLocale();
  const tried = useLocalDocs().filter(
    (d) => local && (!local.commonerId || d.commonerId === local.commonerId) && (!local.assemblyId || d.assemblyId === local.assemblyId),
  );
  const all: (DocItem & { url?: string })[] = [...tried, ...docs];
  if (!all.length)
    return (
      <p className="rounded-lg border border-dashed border-input px-5 py-6 text-center text-base text-muted-foreground">
        {empty ?? t("Niciun document încă.")}
      </p>
    );
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {all.map((d) => (
        <li key={d.id} className="flex items-start gap-3 px-4 py-3 mobile:px-3">
          <span className="mt-0.5 shrink-0">
            <Icon mime={d.mime} />
          </span>
          <div className="min-w-0 flex-1">
            <a
              href={d.url ?? `/api/documents/${d.id}`}
              target="_blank"
              rel="noopener"
              download={d.url && !opensInline(d.mime) ? d.fileName : undefined}
              className="font-medium wrap-anywhere hover:underline"
            >
              {d.title}
            </a>
            {d.url && <span className="ml-2 rounded-sm bg-brand-soft px-1.5 py-0.5 text-xs font-medium text-brand">{t("doar în acest browser (demo)")}</span>}
            <div className="text-base text-muted-foreground wrap-anywhere">
              {[
                t(docKindLabel[docKindOf(d.kind)]),
                d.docNumber ? `${t("nr.")} ${d.docNumber}` : null,
                d.docDate ? fmtDate(d.docDate, locale) : null,
                formatBytes(d.size, locale),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              {!hide.member && d.commonerId && d.commonerName && (
                <Link href={`/app/membri/${d.commonerId}`} className="hover:text-foreground hover:underline">
                  {t("Membru: {name}", { name: d.commonerName })}
                </Link>
              )}
              {d.mutationSummary && <span className="wrap-anywhere">{t("Schimbare: {summary}", { summary: d.mutationSummary })}</span>}
              {!hide.assembly && d.assemblyId && d.assemblyTitle && (
                <Link href={`/app/adunari/${d.assemblyId}`} className="hover:text-foreground hover:underline">
                  {t("Adunare: {title}", { title: d.assemblyTitle })}
                </Link>
              )}
              <span>
                {t("Adăugat la {date}", { date: fmtDate(d.createdAt, locale) })}
                {d.uploaderName ? ` · ${d.uploaderName}` : ""}
              </span>
            </div>
          </div>
          {d.url ? (
            <Button variant="ghost" size="icon" aria-label={t("Scoate documentul {title}", { title: d.title })} onClick={() => localStore.remove(d.id)}>
              <TrashIcon />
            </Button>
          ) : (
            <DocActions d={d} canEdit={canEdit} members={members} assemblies={assemblies} />
          )}
        </li>
      ))}
    </ul>
  );
}

function DocActions({ d, canEdit, members, assemblies }: { d: DocItem; canEdit: boolean; members: MemberOpt[]; assemblies: AssemblyOpt[] }) {
  const t = useT();
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const [pending, start] = useTransition();
  const fromDoc = (): Form => ({
    title: d.title,
    kind: docKindOf(d.kind),
    docNumber: d.docNumber ?? "",
    docDate: d.docDate ?? "",
    member: d.commonerName ?? "",
    assemblyId: d.assemblyId ?? "",
    mutationId: d.mutationId ?? "",
  });
  const [v, setV] = useState<Form>(fromDoc);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("Acțiuni pentru documentul {title}", { title: d.title })} />}>
          <DotsThreeIcon weight="bold" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem render={<a href={`/api/documents/${d.id}`} target="_blank" rel="noopener" />}>
            <FileTextIcon /> {opensInline(d.mime) ? t("Deschide") : t("Descarcă")}
          </DropdownMenuItem>
          {opensInline(d.mime) && (
            <DropdownMenuItem render={<a href={`/api/documents/${d.id}?descarca=1`} />}>
              <DownloadSimpleIcon /> {t("Descarcă")}
            </DropdownMenuItem>
          )}
          {canEdit && (
            <>
              <DropdownMenuItem
                onClick={() => {
                  setV(fromDoc());
                  setEdit(true);
                }}
              >
                <PencilSimpleIcon /> {t("Modifică detaliile")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setDel(true)} className="text-destructive">
                <TrashIcon /> {t("Șterge")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent className="sm:max-w-[40rem]">
          <DialogHeader>
            <DialogTitle>{t("Modifică detaliile documentului")}</DialogTitle>
            <DialogDescription className="wrap-anywhere">{d.fileName}</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const member = members.find((m) => m.name === v.member.trim())?.id ?? (v.member.trim() === (d.commonerName ?? "") ? d.commonerId : null);
              if (v.member.trim() && !member) return void showError(t("Alegeți membrul din listă sau lăsați câmpul gol."));
              start(async () => {
                const r = await updateDocumentAction({
                  id: d.id,
                  title: v.title,
                  kind: v.kind,
                  docNumber: v.docNumber,
                  docDate: v.docDate,
                  commonerId: member,
                  // The register change belongs to the member: another member, another change (none).
                  mutationId: member === d.commonerId ? d.mutationId : null,
                  assemblyId: v.assemblyId,
                });
                if (!r.ok) return void showError(r.error);
                toast.success(t("Documentul a fost actualizat."));
                setEdit(false);
                router.refresh();
              });
            }}
          >
            <MetaFields v={v} set={(p) => setV((x) => ({ ...x, ...p }))} members={members} assemblies={assemblies} mutations={[]} idp={`ed-${d.id}`} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEdit(false)}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {t("Salvează")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmAction
        open={del}
        onOpenChange={setDel}
        action={t("Șterge documentul")}
        subject={t("„{title}” se șterge din arhivă, cu fișierul lui. Ștergerea nu se poate anula; rămâne doar mențiunea din jurnal.", { title: d.title })}
        onConfirm={() =>
          start(async () => {
            const r = await deleteDocumentAction(d.id);
            if (!r.ok) return void showError(r.error);
            toast.success(t("Documentul a fost șters."));
            router.refresh();
          })
        }
      />
    </>
  );
}
