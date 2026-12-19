import "server-only";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import ExcelJS from "exceljs";
import type { Locale } from "@/i18n/config";
import {
  assemblyStatusLabel,
  choiceLabel,
  followStatusLabel,
  kindLabel,
  majorityLabel,
  mandateRoleText,
  mutationKindLabel,
  registerModeLabel,
  statusLabel,
} from "@/i18n/ro";
import { localizeSummary } from "@/i18n/summary";
import type { T } from "@/i18n/translate";
import { DOC_KINDS, type DocKind, docKindLabel, docKindOf, extOf } from "@/lib/documents";
import { type Decision, itemOutcomes, type Presence } from "@/lib/domain/assembly";
import { fromUnits } from "@/lib/domain/shares";
import { auditSentence } from "../audit-text";
import { db, schema } from "../db";
import { getProfile, listCommoners, listDistributions, listMutations } from "../repo";

const ZONE = "Europe/Bucharest";
const wallParts = (d: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;

/** A moment as Excel shows it: the Romanian wall-clock time (Excel dates carry no time zone). */
export function excelDateTime(v: Date | string | null | undefined): Date | null {
  if (!v) return null;
  const p = wallParts(v instanceof Date ? v : new Date(v));
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second));
}
/** A calendar date ("2026-03-21") as an Excel date. */
export function excelDate(iso: string | null | undefined): Date | null {
  return iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null;
}
/** A moment for the JSON file: Romanian local time with its offset ("2026-12-17T23:33:10+02:00"), never bare UTC. */
export function isoLocal(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  const p = wallParts(d);
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const off = Math.round((local - Math.floor(d.getTime() / 1000) * 1000) / 60000);
  const sign = off >= 0 ? "+" : "-";
  const hh = String(Math.floor(Math.abs(off) / 60)).padStart(2, "0");
  const mm = String(Math.abs(off) % 60).padStart(2, "0");
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${sign}${hh}:${mm}`;
}

/** A name that works as a file or folder name on Windows, macOS and Linux (diacritics kept). */
export function safeName(s: string, max = 100): string {
  const clean = s
    // "nr. 119/2026" keeps its meaning as "nr. 119-2026"; the other characters Windows refuses become spaces.
    .replace(/[/\\]/g, "-")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are not allowed in file names
    .replace(/[<>:"|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  return clean.slice(0, max).trim() || "document";
}
/** Plain ASCII for the download's file name ("Composesoratul Valea Brazilor" → "composesoratul-valea-brazilor"). */
export function asciiSlug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 60);
}

type Col = { header: string; key: string; width: number; numFmt?: string };
function sheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.numFmt ? { numFmt: c.numFmt } : {} }));
  ws.addRows(rows);
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.alignment = { vertical: "middle", wrapText: true };
  head.height = 22;
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF1EC" } };
    c.border = { bottom: { style: "thin", color: { argb: "FFB9BFB4" } } };
  });
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

const DATE = "dd.mm.yyyy";
const DATETIME = "dd.mm.yyyy hh:mm";

/** The names of the files at the top of the zip, in the reader's language. */
export const exportFileNames = (t: T) => ({
  workbook: `${t("registrul-obstii")}.xlsx`,
  json: `${t("date-complete")}.json`,
  readme: `${t("CITITI-MA")}.txt`,
  folder: t("documente"),
});

/** One archive file to put in the zip: where it goes and how to read its bytes. */
export type ExportFile = { id: string; path: string; title: string };

export type FullExport = {
  /** The download's name, without extension. */
  name: string;
  workbook: ExcelJS.Workbook;
  json: unknown;
  files: ExportFile[];
  /** The read-me, given the documents that could not be read (filled in once the files were added). */
  readme: (missing: ExportFile[]) => string;
};

/**
 * Everything the commons holds in Răzeș, readable by people (one Excel workbook, the scanned documents in folders,
 * a read-me) and by programs (a JSON file). Names and register numbers next to every reference, shares in the
 * commons' own unit, times in Romanian time. Internal fields (ids of the organization, counters, reminders) stay out.
 */
export async function buildFullExport(orgId: string, t: T, locale: Locale, exportedBy: string): Promise<FullExport> {
  const now = new Date();
  const [org] = await db.select({ name: schema.organization.name }).from(schema.organization).where(eq(schema.organization.id, orgId));
  const profile = await getProfile(orgId);
  const egal = profile?.registerMode === "egalitarian";
  const unit = profile?.shareUnit ?? t("cote");
  const dec = profile?.shareDecimals ?? 2;
  const shareFmt = dec > 0 ? `#,##0.${"0".repeat(dec)}` : "#,##0";
  const commonsName = profile?.legalName ?? org?.name ?? "Răzeș";

  const [members, mutations, assemblies, distributions, mandates, documents, journal] = await Promise.all([
    listCommoners(orgId, { includeDeleted: true }),
    listMutations(orgId, 1_000_000),
    db
      .select()
      .from(schema.assembly)
      .where(and(eq(schema.assembly.organizationId, orgId), isNull(schema.assembly.deletedAt)))
      .orderBy(asc(schema.assembly.heldAt)),
    listDistributions(orgId),
    db.select().from(schema.boardMandate).where(eq(schema.boardMandate.organizationId, orgId)).orderBy(asc(schema.boardMandate.startDate)),
    db
      .select({
        id: schema.document.id,
        title: schema.document.title,
        kind: schema.document.kind,
        docNumber: schema.document.docNumber,
        docDate: schema.document.docDate,
        fileName: schema.document.fileName,
        size: schema.document.size,
        commonerId: schema.document.commonerId,
        mutationId: schema.document.mutationId,
        assemblyId: schema.document.assemblyId,
        createdAt: schema.document.createdAt,
      })
      .from(schema.document)
      .where(eq(schema.document.organizationId, orgId))
      .orderBy(asc(schema.document.createdAt)),
    db
      .select()
      .from(schema.auditLog)
      .where(and(eq(schema.auditLog.organizationId, orgId), ne(schema.auditLog.action, "demo_create")))
      .orderBy(asc(schema.auditLog.at)),
  ]);
  const assemblyIds = assemblies.map((a) => a.id);
  const distributionIds = distributions.map((d) => d.id);
  const [roll, items, allocations] = await Promise.all([
    assemblyIds.length
      ? db
          .select()
          .from(schema.assemblyRoll)
          .where(and(eq(schema.assemblyRoll.organizationId, orgId), inArray(schema.assemblyRoll.assemblyId, assemblyIds)))
      : [],
    assemblyIds.length
      ? db
          .select()
          .from(schema.agendaItem)
          .where(and(eq(schema.agendaItem.organizationId, orgId), inArray(schema.agendaItem.assemblyId, assemblyIds)))
          .orderBy(asc(schema.agendaItem.position))
      : [],
    distributionIds.length
      ? db
          .select()
          .from(schema.allocation)
          .where(and(eq(schema.allocation.organizationId, orgId), inArray(schema.allocation.distributionId, distributionIds)))
      : [],
  ]);
  const votes = items.length
    ? await db
        .select({ agendaItemId: schema.vote.agendaItemId, commonerId: schema.vote.commonerId, choice: schema.vote.choice })
        .from(schema.vote)
        .where(
          and(
            eq(schema.vote.organizationId, orgId),
            inArray(
              schema.vote.agendaItemId,
              items.map((i) => i.id),
            ),
          ),
        )
    : [];
  const actorIds = [...new Set(journal.map((j) => j.actorId).filter((x): x is string => !!x))];
  const users = actorIds.length
    ? await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, actorIds))
    : [];

  // Lookups: every reference is shown with the person's register number and name.
  const member = new Map(members.map((m) => [m.id, m]));
  const nr = (id: string | null) => (id ? (member.get(id)?.registryNo ?? null) : null);
  const name = (id: string | null) => (id ? (member.get(id)?.fullName ?? t("persoană ștearsă")) : null);
  const assemblyById = new Map(assemblies.map((a) => [a.id, a]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const distById = new Map(distributions.map((d) => [d.id, d]));
  const mutationById = new Map(mutations.map((m) => [m.id, m]));
  const userName = new Map(users.map((u) => [u.id, u.name]));
  const share = (units: number) => fromUnits(units);
  const total = members.filter((m) => !m.deletedAt).reduce((a, m) => a + m.units, 0);
  const yesNo = (b: boolean) => (b ? t("Da") : t("Nu"));
  const presenceText = (p: string) => (p === "present" ? t("Prezent") : p === "proxy" ? t("Prin procură") : t("Absent"));
  const outcomeText: Record<Decision, string> = {
    adopted: t("Adoptată"),
    rejected: t("Respinsă"),
    no_quorum: t("Fără cvorum"),
    not_voted: t("Nevotată"),
  };
  const kindText = (k: string) => (k === "extraordinary" ? t("Extraordinară") : t("Ordinară"));
  const modeText = (m: string) => (m === "weighted" ? t("vot pe cote") : t("un membru, un vot"));
  const distKind = (k: string) => (k === "money" ? t("Bani") : t("Lemne"));
  const distStatus = (s: string) => (s === "draft" ? t("Propunere") : t("Aprobată"));
  const actor = (j: (typeof journal)[number]) =>
    j.actorId
      ? (userName.get(j.actorId) ?? t("utilizator șters"))
      : j.action === "assisted_import"
        ? t("Echipa Răzeș")
        : ((j.data as { actor?: string } | null)?.actor ?? t("sistem"));
  const authorText = (a: string) => (a === "echipa" ? t("Echipa Răzeș") : a === "sistem" ? t("sistem") : a);

  // The outcome of every agenda item, from the roll and the votes of its assembly (as on the assembly's page).
  const outcome = new Map<string, Decision>();
  const tally = new Map<string, { for: number; against: number; abstain: number }>();
  for (const a of assemblies) {
    const own = items.filter((i) => i.assemblyId === a.id);
    const ownIds = new Set(own.map((i) => i.id));
    const res = itemOutcomes({
      roll: roll.filter((r) => r.assemblyId === a.id).map((r) => ({ ...r, presence: r.presence as Presence })),
      items: own,
      votes: votes.filter((v) => ownIds.has(v.agendaItemId)),
      votingMode: a.votingMode,
      quorumBasis: a.quorumBasis,
      quorumPct: a.quorumPct,
    });
    for (const [k, v] of res) outcome.set(k, v);
  }
  for (const v of votes) {
    const c = tally.get(v.agendaItemId) ?? { for: 0, against: 0, abstain: 0 };
    if (v.choice === "for" || v.choice === "against" || v.choice === "abstain") c[v.choice]++;
    tally.set(v.agendaItemId, c);
  }

  // Where each document goes in the zip: documente/<kind>/<date> <title>.<ext>, never twice the same path.
  const names = exportFileNames(t);
  const used = new Set<string>();
  const folder = (k: string) => safeName(t(docKindLabel[docKindOf(k) as DocKind] ?? docKindLabel.other), 60);
  const files: ExportFile[] = documents.map((d) => {
    const ext = extOf(d.fileName) || "bin";
    const base = safeName(`${d.docDate ?? d.createdAt.toISOString().slice(0, 10)} ${d.title}`);
    let path = `${names.folder}/${folder(d.kind)}/${base}.${ext}`;
    for (let i = 2; used.has(path.toLowerCase()); i++) path = `${names.folder}/${folder(d.kind)}/${base} (${i}).${ext}`;
    used.add(path.toLowerCase());
    return { id: d.id, path, title: d.title };
  });
  const pathOf = new Map(files.map((f) => [f.id, f.path]));

  // ── Excel ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const wb = new ExcelJS.Workbook();
  wb.creator = "Răzeș";
  wb.created = now;

  const info: [string, unknown][] = [
    [t("Denumirea"), commonsName],
    [t("Forma"), profile ? t(kindLabel[profile.kind] ?? profile.kind) : ""],
    [t("CIF"), profile?.cif ?? ""],
    [t("Județul"), profile?.county ?? ""],
    [t("Localitatea"), profile?.locality ?? ""],
    [t("Înregistrare"), profile?.registryInfo ?? ""],
    [t("Ocolul silvic"), profile?.forestOffice ?? ""],
    [t("Registrul"), profile ? t(registerModeLabel[profile.registerMode] ?? profile.registerMode) : ""],
    ...(egal ? [] : ([[t("Unitatea cotei"), unit]] as [string, unknown][])),
    [t("Votul în adunare"), profile ? modeText(profile.votingMode) : ""],
    [t("Cvorum"), profile ? `${profile.quorumPct} %` : ""],
    [t("Membri în registru"), members.filter((m) => !m.deletedAt).length],
    [t("Documente în arhivă"), documents.length],
    [t("Exportat la"), excelDateTime(now)],
    [t("Exportat de"), exportedBy],
  ];
  const infoWs = sheet(
    wb,
    t("Obștea"),
    [
      { header: t("Ce"), key: "k", width: 26 },
      { header: t("Valoare"), key: "v", width: 60 },
    ],
    info.map(([k, v]) => ({ k, v })),
  );
  infoWs.getCell(`B${info.length + 1}`).numFmt = DATETIME;

  sheet(
    wb,
    egal ? t("Tabelul proprietarilor") : t("Membri și cote"),
    [
      { header: t("Nr."), key: "nr", width: 7 },
      { header: t("Nume"), key: "name", width: 30 },
      { header: t("Stare"), key: "status", width: 18 },
      ...(egal
        ? []
        : [
            { header: t("Cotă ({unit})", { unit }), key: "share", width: 14, numFmt: shareFmt },
            { header: t("Procent"), key: "pct", width: 11, numFmt: "0.000%" },
          ]),
      { header: t("Localitate"), key: "loc", width: 18 },
      { header: t("Adresă"), key: "addr", width: 28 },
      { header: t("Telefon"), key: "phone", width: 14 },
      { header: t("E-mail"), key: "email", width: 24 },
      { header: t("Data nașterii"), key: "birth", width: 13, numFmt: DATE },
      { header: t("Data decesului"), key: "death", width: 13, numFmt: DATE },
      { header: t("Note"), key: "notes", width: 30 },
      { header: t("Scos din registru la"), key: "out", width: 16, numFmt: DATE },
    ],
    members.map((m) => ({
      nr: m.registryNo,
      name: m.fullName,
      status: t(statusLabel[m.status] ?? m.status),
      share: share(m.units),
      pct: total > 0 && !m.deletedAt ? m.units / total : 0,
      loc: m.locality ?? "",
      addr: m.address ?? "",
      phone: m.phone ?? "",
      email: m.email ?? "",
      birth: excelDate(m.birthDate),
      death: excelDate(m.deathDate),
      notes: m.notes ?? "",
      out: excelDateTime(m.deletedAt),
    })),
  );

  const changes = [...mutations].sort((a, b) =>
    a.effectiveDate === b.effectiveDate ? +a.createdAt - +b.createdAt : a.effectiveDate < b.effectiveDate ? -1 : 1,
  );
  sheet(
    wb,
    t("Schimbări în registru"),
    [
      { header: t("Data"), key: "date", width: 12, numFmt: DATE },
      { header: t("Tip"), key: "kind", width: 16 },
      { header: t("Rezumat"), key: "summary", width: 40 },
      { header: t("Nr."), key: "nr", width: 7 },
      { header: t("Membru"), key: "name", width: 28 },
      { header: egal ? t("Pe tabel") : t("Variație ({unit})", { unit }), key: "delta", width: 14, numFmt: egal ? undefined : shareFmt },
      { header: t("Actul"), key: "doc", width: 30 },
      { header: t("Nr. act"), key: "docNo", width: 12 },
      { header: t("Data actului"), key: "docDate", width: 12, numFmt: DATE },
      { header: t("Emitent"), key: "issuer", width: 22 },
      { header: t("Note"), key: "notes", width: 24 },
      { header: t("Anulată"), key: "reversed", width: 9 },
      { header: t("Înregistrată de"), key: "by", width: 20 },
      { header: t("Înregistrată la"), key: "at", width: 16, numFmt: DATETIME },
    ],
    changes.flatMap((m) =>
      (m.entries.length ? m.entries : [null]).map((e) => ({
        date: excelDate(m.effectiveDate),
        kind: t(mutationKindLabel[m.kind] ?? m.kind),
        summary: localizeSummary(m.summary, t),
        nr: e?.registryNo ?? "",
        name: e?.fullName ?? "",
        delta: e ? (egal ? (e.delta > 0 ? t("intră") : t("iese")) : share(e.delta)) : "",
        doc: m.docType ?? "",
        docNo: m.docNumber ?? "",
        docDate: excelDate(m.docDate),
        issuer: m.docIssuer ?? "",
        notes: m.notes ?? "",
        reversed: yesNo(!!m.reversedById),
        by: authorText(m.author),
        at: excelDateTime(m.createdAt),
      })),
    ),
  );

  sheet(
    wb,
    t("Adunări"),
    [
      { header: t("Data"), key: "date", width: 12, numFmt: DATE },
      { header: t("Adunarea"), key: "title", width: 36 },
      { header: t("Tip"), key: "kind", width: 14 },
      { header: t("Locul"), key: "place", width: 22 },
      { header: t("Stare"), key: "status", width: 14 },
      { header: t("Convocarea"), key: "call", width: 16 },
      { header: t("Votul"), key: "mode", width: 18 },
      { header: t("Cvorum"), key: "quorum", width: 10 },
      { header: t("Pe listă"), key: "roll", width: 10 },
      { header: t("Prezenți"), key: "present", width: 10 },
      { header: t("Încheiată la"), key: "closed", width: 16, numFmt: DATETIME },
    ],
    assemblies.map((a) => {
      const own = roll.filter((r) => r.assemblyId === a.id);
      return {
        date: excelDate(a.heldAt),
        title: a.title,
        kind: kindText(a.kind),
        place: a.location ?? "",
        status: t(assemblyStatusLabel[a.status] ?? a.status),
        call: a.call === "second" ? t("a doua convocare") : t("prima convocare"),
        mode: modeText(a.votingMode),
        quorum: `${a.quorumPct} %`,
        roll: own.length,
        present: own.filter((r) => r.presence !== "absent").length,
        closed: excelDateTime(a.closedAt),
      };
    }),
  );

  sheet(
    wb,
    t("Prezență"),
    [
      { header: t("Data"), key: "date", width: 12, numFmt: DATE },
      { header: t("Adunarea"), key: "assembly", width: 32 },
      { header: t("Nr."), key: "nr", width: 7 },
      { header: t("Membru"), key: "name", width: 28 },
      ...(egal ? [] : [{ header: t("Cotă ({unit})", { unit }), key: "share", width: 14, numFmt: shareFmt }]),
      { header: t("Prezența"), key: "presence", width: 14 },
      { header: t("Reprezentat de"), key: "proxy", width: 24 },
      { header: t("Sosit la"), key: "at", width: 16, numFmt: DATETIME },
    ],
    roll
      .map((r) => ({ r, a: assemblyById.get(r.assemblyId) }))
      .sort((x, y) => (x.a?.heldAt ?? "").localeCompare(y.a?.heldAt ?? "") || (nr(x.r.commonerId) ?? 0) - (nr(y.r.commonerId) ?? 0))
      .map(({ r, a }) => ({
        date: excelDate(a?.heldAt),
        assembly: a?.title ?? "",
        nr: nr(r.commonerId),
        name: name(r.commonerId),
        share: share(r.sharesUnits),
        presence: presenceText(r.presence),
        proxy: r.proxyName ?? "",
        at: excelDateTime(r.checkedInAt),
      })),
  );

  const itemRows = items
    .map((i) => ({ i, a: assemblyById.get(i.assemblyId) }))
    .sort((x, y) => (x.a?.heldAt ?? "").localeCompare(y.a?.heldAt ?? "") || x.i.position - y.i.position);
  sheet(
    wb,
    t("Hotărâri"),
    [
      { header: t("Data"), key: "date", width: 12, numFmt: DATE },
      { header: t("Adunarea"), key: "assembly", width: 30 },
      { header: t("Punct"), key: "pos", width: 7 },
      { header: t("Hotărârea"), key: "title", width: 44 },
      { header: t("Majoritate"), key: "majority", width: 18 },
      { header: t("Pentru"), key: "for", width: 9 },
      { header: t("Împotrivă"), key: "against", width: 10 },
      { header: t("Abținere"), key: "abstain", width: 10 },
      { header: t("Rezultat"), key: "result", width: 13 },
      { header: t("Stadiu"), key: "follow", width: 13 },
      { header: t("Responsabil"), key: "owner", width: 20 },
      { header: t("Termen"), key: "due", width: 12, numFmt: DATE },
      { header: t("Notă"), key: "note", width: 30 },
    ],
    itemRows.map(({ i, a }) => {
      const res = outcome.get(i.id) ?? "not_voted";
      const c = tally.get(i.id) ?? { for: 0, against: 0, abstain: 0 };
      return {
        date: excelDate(a?.heldAt),
        assembly: a?.title ?? "",
        pos: i.position,
        title: i.title,
        majority: t(majorityLabel[i.majority] ?? i.majority),
        for: c.for,
        against: c.against,
        abstain: c.abstain,
        result: outcomeText[res],
        follow: res === "adopted" ? t(followStatusLabel[i.followStatus ?? "todo"] ?? followStatusLabel.todo) : "",
        owner: i.followOwner ?? "",
        due: excelDate(i.followDue),
        note: i.followNote ?? "",
      };
    }),
  );

  sheet(
    wb,
    t("Voturi"),
    [
      { header: t("Data"), key: "date", width: 12, numFmt: DATE },
      { header: t("Adunarea"), key: "assembly", width: 30 },
      { header: t("Punct"), key: "pos", width: 7 },
      { header: t("Hotărârea"), key: "item", width: 40 },
      { header: t("Nr."), key: "nr", width: 7 },
      { header: t("Membru"), key: "name", width: 28 },
      { header: t("Votul"), key: "choice", width: 12 },
    ],
    votes
      .map((v) => {
        const i = itemById.get(v.agendaItemId);
        return { v, i, a: i ? assemblyById.get(i.assemblyId) : undefined };
      })
      .sort(
        (x, y) =>
          (x.a?.heldAt ?? "").localeCompare(y.a?.heldAt ?? "") ||
          (x.i?.position ?? 0) - (y.i?.position ?? 0) ||
          (nr(x.v.commonerId) ?? 0) - (nr(y.v.commonerId) ?? 0),
      )
      .map(({ v, i, a }) => ({
        date: excelDate(a?.heldAt),
        assembly: a?.title ?? "",
        pos: i?.position ?? "",
        item: i?.title ?? "",
        nr: nr(v.commonerId),
        name: name(v.commonerId),
        choice: t(choiceLabel[v.choice] ?? v.choice),
      })),
  );

  sheet(
    wb,
    t("Împărțiri"),
    [
      { header: t("Împărțirea"), key: "title", width: 34 },
      { header: t("Ce"), key: "kind", width: 9 },
      { header: t("Total"), key: "total", width: 14, numFmt: "#,##0.00" },
      { header: t("Unitate"), key: "unit", width: 8 },
      { header: t("Împărțit"), key: "basis", width: 10 },
      { header: t("Stare"), key: "status", width: 12 },
      { header: t("Beneficiari"), key: "recipients", width: 11 },
      { header: t("Predate"), key: "delivered", width: 9 },
      { header: t("Creată la"), key: "at", width: 16, numFmt: DATETIME },
    ],
    [...distributions].reverse().map((d) => ({
      title: d.title,
      kind: distKind(d.kind),
      total: Number(d.totalAmount),
      unit: d.unit === "lei" ? t("lei") : d.unit,
      basis: d.basis === "equal" ? t("egal") : t("pe cote"),
      status: distStatus(d.status),
      recipients: d.recipients,
      delivered: d.delivered,
      at: excelDateTime(d.createdAt),
    })),
  );

  sheet(
    wb,
    t("Ce a primit fiecare"),
    [
      { header: t("Împărțirea"), key: "dist", width: 32 },
      { header: t("Nr."), key: "nr", width: 7 },
      { header: t("Membru"), key: "name", width: 28 },
      { header: t("Cantitate / brut"), key: "amount", width: 14, numFmt: "#,##0.00" },
      { header: t("Impozit"), key: "tax", width: 11, numFmt: "#,##0.00" },
      { header: t("Net"), key: "net", width: 12, numFmt: "#,##0.00" },
      { header: t("Unitate"), key: "unit", width: 8 },
      { header: t("Predat la"), key: "at", width: 16, numFmt: DATETIME },
    ],
    allocations
      .map((al) => ({ al, d: distById.get(al.distributionId) }))
      .sort((x, y) => +(x.d?.createdAt ?? 0) - +(y.d?.createdAt ?? 0) || (nr(x.al.commonerId) ?? 0) - (nr(y.al.commonerId) ?? 0))
      .map(({ al, d }) => ({
        dist: d?.title ?? "",
        nr: nr(al.commonerId),
        name: name(al.commonerId),
        amount: Number(al.amount),
        tax: Number(al.tax),
        net: Number(al.net),
        unit: d?.unit === "lei" ? t("lei") : (d?.unit ?? ""),
        at: excelDateTime(al.deliveredAt),
      })),
  );

  sheet(
    wb,
    t("Conducere"),
    [
      { header: t("Funcția"), key: "role", width: 26 },
      { header: t("Persoana"), key: "person", width: 28 },
      { header: t("Nr."), key: "nr", width: 7 },
      { header: t("De la"), key: "from", width: 12, numFmt: DATE },
      { header: t("Până la"), key: "to", width: 12, numFmt: DATE },
      { header: t("Ales prin"), key: "elected", width: 30 },
      { header: t("Încheiat la"), key: "ended", width: 12, numFmt: DATE },
      { header: t("Motivul"), key: "reason", width: 24 },
    ],
    mandates.map((m) => ({
      role: mandateRoleText(t, m),
      person: m.personName,
      nr: nr(m.commonerId),
      from: excelDate(m.startDate),
      to: excelDate(m.endDate),
      elected: m.electedBy ?? "",
      ended: excelDate(m.endedOn),
      reason: m.endReason ?? "",
    })),
  );

  sheet(
    wb,
    t("Documente"),
    [
      { header: t("Titlu"), key: "title", width: 34 },
      { header: t("Tip"), key: "kind", width: 22 },
      { header: t("Nr. act"), key: "no", width: 12 },
      { header: t("Data actului"), key: "date", width: 12, numFmt: DATE },
      { header: t("Membru"), key: "member", width: 26 },
      { header: t("Schimbarea din registru"), key: "mutation", width: 30 },
      { header: t("Adunarea"), key: "assembly", width: 28 },
      { header: t("Fișierul în arhivă"), key: "path", width: 60 },
      { header: t("Mărime (KB)"), key: "size", width: 11, numFmt: "#,##0" },
      { header: t("Adăugat la"), key: "at", width: 16, numFmt: DATETIME },
    ],
    documents.map((d) => ({
      title: d.title,
      kind: t(docKindLabel[docKindOf(d.kind)]),
      no: d.docNumber ?? "",
      date: excelDate(d.docDate),
      member: d.commonerId ? `${name(d.commonerId)} (${t("nr.")} ${nr(d.commonerId) ?? "—"})` : "",
      mutation: d.mutationId ? localizeSummary(mutationById.get(d.mutationId)?.summary ?? "", t) : "",
      assembly: d.assemblyId ? (assemblyById.get(d.assemblyId)?.title ?? "") : "",
      path: pathOf.get(d.id) ?? "",
      size: Math.ceil(d.size / 1024),
      at: excelDateTime(d.createdAt),
    })),
  );

  sheet(
    wb,
    t("Jurnal"),
    [
      { header: t("Data și ora"), key: "at", width: 17, numFmt: DATETIME },
      { header: t("Cine"), key: "who", width: 26 },
      { header: t("Ce a făcut"), key: "what", width: 60 },
    ],
    journal.map((j) => ({ at: excelDateTime(j.at), who: actor(j), what: auditSentence(t, j.action, j.entity, j.data) })),
  );

  // ── JSON, for programs ───────────────────────────────────────────────────────────────────────────────────────────
  const ref = (id: string | null) => (id ? { registryNo: nr(id), name: name(id) } : null);
  const json = {
    format: "razes-export",
    version: 2,
    exportedAt: isoLocal(now),
    notes: {
      times: "Local time in Romania, with its UTC offset. Calendar dates are YYYY-MM-DD.",
      shares: egal ? "Egalitarian register: every member on the table has one equal right." : `Shares in the commons' unit (${unit}).`,
      files: "Each document's file is in the zip at documents[].file.",
    },
    commons: profile && {
      name: commonsName,
      kind: profile.kind,
      cif: profile.cif,
      county: profile.county,
      locality: profile.locality,
      registryInfo: profile.registryInfo,
      forestOffice: profile.forestOffice,
      registerMode: profile.registerMode,
      shareUnit: egal ? null : unit,
      shareDecimals: dec,
      votingMode: profile.votingMode,
      quorumBasis: profile.quorumBasis,
      quorumPct: profile.quorumPct,
      secondCallQuorumPct: profile.secondCallQuorumPct,
    },
    members: members.map((m) => ({
      id: m.id,
      registryNo: m.registryNo,
      name: m.fullName,
      status: m.status,
      share: share(m.units),
      locality: m.locality,
      address: m.address,
      phone: m.phone,
      email: m.email,
      birthDate: m.birthDate,
      deathDate: m.deathDate,
      notes: m.notes,
      removedFromRegisterAt: isoLocal(m.deletedAt),
    })),
    registerChanges: changes.map((m) => ({
      id: m.id,
      kind: m.kind,
      effectiveDate: m.effectiveDate,
      summary: m.summary,
      document: { type: m.docType, number: m.docNumber, date: m.docDate, issuer: m.docIssuer },
      notes: m.notes,
      reverses: m.reversesId,
      reversedBy: m.reversedById,
      recordedBy: authorText(m.author),
      recordedAt: isoLocal(m.createdAt),
      entries: m.entries.map((e) => ({ registryNo: e.registryNo, name: e.fullName, change: share(e.delta) })),
    })),
    assemblies: assemblies.map((a) => ({
      id: a.id,
      title: a.title,
      kind: a.kind,
      heldAt: a.heldAt,
      location: a.location,
      status: a.status,
      call: a.call,
      votingMode: a.votingMode,
      quorumBasis: a.quorumBasis,
      quorumPct: a.quorumPct,
      closedAt: isoLocal(a.closedAt),
      roll: roll
        .filter((r) => r.assemblyId === a.id)
        .map((r) => ({ ...ref(r.commonerId), share: share(r.sharesUnits), presence: r.presence, proxy: r.proxyName, arrivedAt: isoLocal(r.checkedInAt) })),
      agenda: items
        .filter((i) => i.assemblyId === a.id)
        .map((i) => ({
          position: i.position,
          title: i.title,
          majority: i.majority,
          result: outcome.get(i.id) ?? "not_voted",
          followUp: { status: i.followStatus, owner: i.followOwner, due: i.followDue, note: i.followNote },
          votes: votes.filter((v) => v.agendaItemId === i.id).map((v) => ({ ...ref(v.commonerId), choice: v.choice })),
        })),
    })),
    distributions: [...distributions].reverse().map((d) => ({
      id: d.id,
      title: d.title,
      kind: d.kind,
      unit: d.unit,
      total: Number(d.totalAmount),
      basis: d.basis,
      status: d.status,
      createdAt: isoLocal(d.createdAt),
      allocations: allocations
        .filter((al) => al.distributionId === d.id)
        .map((al) => ({ ...ref(al.commonerId), amount: Number(al.amount), tax: Number(al.tax), net: Number(al.net), deliveredAt: isoLocal(al.deliveredAt) })),
    })),
    leadership: mandates.map((m) => ({
      role: m.role,
      title: mandateRoleText(t, m),
      person: m.personName,
      registryNo: nr(m.commonerId),
      from: m.startDate,
      to: m.endDate,
      electedBy: m.electedBy,
      endedOn: m.endedOn,
      endReason: m.endReason,
    })),
    documents: documents.map((d) => ({
      id: d.id,
      title: d.title,
      kind: d.kind,
      number: d.docNumber,
      date: d.docDate,
      originalFileName: d.fileName,
      file: pathOf.get(d.id),
      size: d.size,
      member: ref(d.commonerId),
      registerChange: d.mutationId,
      assembly: d.assemblyId,
      addedAt: isoLocal(d.createdAt),
    })),
    journal: journal.map((j) => ({
      at: isoLocal(j.at),
      who: actor(j),
      what: auditSentence(t, j.action, j.entity, j.data),
      action: j.action,
      entity: j.entity,
    })),
  };

  const stamp = now.toISOString().slice(0, 10);
  const name_ = `razes-export-${asciiSlug(commonsName) || "obste"}-${stamp}`;
  const when = `${new Intl.DateTimeFormat(locale === "hu" ? "hu-HU" : "ro-RO", { dateStyle: "long", timeStyle: "short", timeZone: ZONE }).format(now)}`;
  const counts = DOC_KINDS.map((k) => [k, documents.filter((d) => docKindOf(d.kind) === k).length] as const).filter(([, n]) => n > 0);

  const readme = (missing: ExportFile[]) =>
    [
      t("EXPORTUL DATELOR OBȘTII · Răzeș"),
      "",
      `${commonsName}`,
      t("Exportat la {when}, de {who}.", { when, who: exportedBy }),
      "",
      t("Ce conține arhiva:"),
      "",
      `• ${names.workbook}`,
      `  ${t("Toate datele, de citit în Excel sau LibreOffice, câte o foaie pentru fiecare: obștea, membrii și cotele, schimbările din registru, adunările, prezența, hotărârile, voturile, împărțirile, ce a primit fiecare, conducerea, documentele și jurnalul.")}`,
      `  ${t("Datele și orele sunt în ora României.")}${egal ? "" : ` ${t("Cotele sunt în unitatea obștii ({unit}).", { unit })}`}`,
      "",
      `• ${names.folder}/`,
      `  ${t("Documentele scanate din arhiva obștii ({n}), în câte un folder pentru fiecare tip, cu data actului și titlul în numele fișierului. Foaia „Documente” din Excel arată unde este fiecare.", { n: documents.length - missing.length })}`,
      ...counts.map(([k, n]) => `    - ${t(docKindLabel[k])}: ${n}`),
      ...(missing.length
        ? [
            "",
            `  ${t("Nu s-au putut include {n} documente; descărcați-le din aplicație (Documente):", { n: missing.length })}`,
            ...missing.map((f) => `    - ${f.title}`),
          ]
        : []),
      "",
      `• ${names.json}`,
      `  ${t("Aceleași date, într-un format pentru programe: pentru mutarea datelor în alt program sau pentru arhivare. Nu trebuie deschis de mână.")}`,
      "",
      t("Datele sunt ale obștii. Păstrați arhiva în siguranță: conține date personale ale membrilor (nume, adrese, telefoane)."),
      "",
      "razes.ro",
    ].join("\r\n");

  return { name: name_, workbook: wb, json, files, readme };
}
