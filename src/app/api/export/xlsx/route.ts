import ExcelJS from "exceljs";
import { mutationKindLabel, statusLabel } from "@/i18n/ro";
import { getT } from "@/i18n/server";
import { localizeSummary } from "@/i18n/summary";
import { SCALE } from "@/lib/domain/shares";
import { dividendsPerMember } from "@/lib/reports";
import { matches } from "@/lib/search";
import { db } from "@/server/db";
import { audit, getDistribution, getProfile, listCommoners, listMutations } from "@/server/repo";
import { reportData } from "@/server/reports";
import { orgContext } from "@/server/session";

export const dynamic = "force-dynamic";

type Col = { header: string; key: string; width: number; numFmt?: string };

/** Excel export of the members, the change ledger or one distribution, for any member of the team; every export is audited. */
export async function GET(req: Request) {
  const ctx = await orgContext();
  const { t, locale } = await getT();
  if (!ctx) return Response.json({ error: { code: "unauthorized", message: t("Autentifică-te.") } }, { status: 401 });
  // Everyone in the team already sees these lists on screen (read-only members included); the export is audited.
  const url = new URL(req.url);
  const what = url.searchParams.get("ce");
  const profile = await getProfile(ctx.orgId);
  const egal = profile?.registerMode === "egalitarian";
  const unit = profile?.shareUnit ?? t("cote");
  const dec = profile?.shareDecimals ?? 2;
  const shareFmt = dec > 0 ? `#,##0.${"0".repeat(dec)}` : "#,##0";
  const asDate = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Răzeș";
  wb.created = new Date();
  let sheetName = "";
  let cols: Col[] = [];
  let rows: Record<string, unknown>[] = [];
  let file = "";

  if (what === "membri") {
    const all = await listCommoners(ctx.orgId);
    // The percentage is of the whole commons (as on screen); the rows follow the filter the list had (?stare=, ?q=).
    const total = all.reduce((a, r) => a + r.units, 0);
    const stare = url.searchParams.get("stare");
    const q = (url.searchParams.get("q") ?? "").slice(0, 200);
    const list = all.filter((r) => (!stare || r.status === stare) && matches([r.registryNo, r.fullName, r.locality], q));
    sheetName = egal ? t("Tabelul proprietarilor") : t("Membri și cote");
    file = t("registru-membri");
    cols = [
      { header: t("Nr."), key: "nr", width: 8 },
      { header: t("Nume"), key: "name", width: 32 },
      { header: t("Localitate"), key: "loc", width: 20 },
      ...(egal
        ? [
            { header: t("Data nașterii"), key: "birth", width: 14, numFmt: "dd.mm.yyyy" },
            { header: t("Pe tabel"), key: "onTable", width: 10 },
          ]
        : [
            { header: t("Cotă ({unit})", { unit }), key: "share", width: 14, numFmt: shareFmt },
            { header: t("Procent"), key: "pct", width: 12, numFmt: "0.000%" },
          ]),
      { header: t("Stare"), key: "status", width: 22 },
      { header: t("Telefon"), key: "phone", width: 16 },
      { header: t("Adresă"), key: "addr", width: 32 },
    ];
    rows = list.map((r) => ({
      nr: r.registryNo,
      name: r.fullName,
      loc: r.locality ?? "",
      birth: asDate(r.birthDate),
      onTable: r.units > 0 ? t("da") : t("nu"),
      share: r.units / SCALE,
      pct: total ? r.units / total : 0,
      status: t(statusLabel[r.status] ?? r.status),
      phone: r.phone ?? "",
      addr: r.address ?? "",
    }));
  } else if (what === "mutatii") {
    const list = await listMutations(ctx.orgId, 100000);
    sheetName = t("Schimbări în registru");
    file = t("schimbari-registru");
    cols = [
      { header: t("În vigoare"), key: "date", width: 13, numFmt: "dd.mm.yyyy" },
      { header: t("Tip"), key: "kind", width: 18 },
      { header: t("Ce s-a schimbat"), key: "summary", width: 50 },
      { header: t("Act"), key: "doc", width: 34 },
      { header: t("Înregistrată de"), key: "author", width: 22 },
      { header: t("Înregistrată la"), key: "created", width: 18, numFmt: "dd.mm.yyyy hh:mm" },
      { header: t("Stare"), key: "state", width: 12 },
    ];
    rows = list.map((m) => ({
      date: asDate(m.effectiveDate),
      kind: t(mutationKindLabel[m.kind] ?? m.kind),
      summary: localizeSummary(m.summary, t),
      doc: [m.docType, m.docNumber && `${t("nr.")} ${m.docNumber}`, m.docDate && t("din {date}", { date: m.docDate })].filter(Boolean).join(" "),
      author: m.author === "sistem" ? t("sistem") : m.author === "echipa" ? t("Echipa Răzeș") : m.author,
      created: new Date(m.createdAt),
      state: m.reversedById ? t("anulată") : "",
    }));
  } else if (what === "impartire") {
    const id = url.searchParams.get("id") ?? "";
    const d = /^[0-9a-f-]{36}$/.test(id) ? await getDistribution(ctx.orgId, id) : null;
    if (!d) return Response.json({ error: { code: "not_found", message: t("Împărțirea nu există.") } }, { status: 404 });
    const money = d.kind === "money";
    const u = d.unit === "lei" ? t("lei") : d.unit;
    sheetName = d.title;
    file = d.title;
    cols = [
      { header: t("Nr."), key: "nr", width: 8 },
      { header: t("Nume"), key: "name", width: 32 },
      { header: t("Localitate"), key: "loc", width: 20 },
      { header: money ? t("Brut ({unit})", { unit: u }) : t("Cantitate ({unit})", { unit: u }), key: "amount", width: 14, numFmt: "#,##0.00" },
      ...(money
        ? [
            { header: t("Impozit ({unit})", { unit: u }), key: "tax", width: 14, numFmt: "#,##0.00" },
            { header: t("Net ({unit})", { unit: u }), key: "net", width: 14, numFmt: "#,##0.00" },
          ]
        : []),
      { header: t("Predat la"), key: "delivered", width: 14, numFmt: "dd.mm.yyyy" },
      { header: t("Semnătura"), key: "sign", width: 24 },
    ];
    rows = d.rows.map((r) => ({
      nr: r.registryNo,
      name: r.fullName,
      loc: r.locality ?? "",
      amount: Number(r.amount),
      tax: Number(r.tax ?? 0),
      net: Number(r.net ?? r.amount),
      delivered: r.deliveredAt ? new Date(r.deliveredAt) : null,
      sign: "",
    }));
  } else if (what === "raport") {
    // The Rapoarte page's reports, every row (the page shows the first ones).
    const tip = url.searchParams.get("tip");
    const r = await reportData(ctx.orgId);
    const no = { header: t("Nr."), key: "nr", width: 8 };
    const name = { header: t("Nume"), key: "name", width: 32 };
    const loc = { header: t("Localitate"), key: "loc", width: 20 };
    if (tip === "localitati") {
      sheetName = t("Pe localități");
      file = t("raport-localitati");
      cols = [
        loc,
        { header: t("Membri"), key: "members", width: 10 },
        { header: egal ? t("Pe tabel") : t("Cu cote"), key: "holders", width: 10 },
        ...(egal
          ? []
          : [
              { header: t("Cote ({unit})", { unit }), key: "share", width: 14, numFmt: shareFmt },
              { header: t("Procent"), key: "pct", width: 12, numFmt: "0.00%" },
            ]),
      ];
      rows = r.localities.map((x) => ({
        loc: x.locality ?? t("fără localitate"),
        members: x.members,
        holders: x.holders,
        share: x.units / SCALE,
        pct: x.pct / 100,
      }));
    } else if (tip === "mosteniri") {
      sheetName = t("Moșteniri de înregistrat");
      file = t("raport-mosteniri");
      cols = [
        no,
        name,
        loc,
        { header: t("Stare"), key: "status", width: 20 },
        { header: t("Cotă ({unit})", { unit }), key: "share", width: 14, numFmt: shareFmt },
        { header: t("Data decesului"), key: "death", width: 14, numFmt: "dd.mm.yyyy" },
      ];
      rows = r.successions.map((x) => ({
        nr: x.registryNo,
        name: x.fullName,
        loc: x.locality ?? "",
        status: t(statusLabel[x.status] ?? x.status),
        share: x.units / SCALE,
        death: asDate(x.deathDate),
      }));
    } else if (tip === "date-lipsa") {
      sheetName = t("Date de contact lipsă");
      file = t("raport-date-lipsa");
      cols = [
        no,
        name,
        loc,
        { header: t("Adresă"), key: "addr", width: 30 },
        { header: t("Telefon"), key: "phone", width: 16 },
        { header: t("Email"), key: "email", width: 26 },
        { header: t("Ce lipsește"), key: "missing", width: 28 },
      ];
      rows = r.missing.rows.map((x) => ({
        nr: x.registryNo,
        name: x.fullName,
        loc: x.locality ?? "",
        addr: x.address ?? "",
        phone: x.phone ?? "",
        email: x.email ?? "",
        missing: x.missing.map((f) => (f === "locality" ? t("localitate") : f === "address" ? t("adresă") : t("telefon"))).join(", "),
      }));
    } else if (tip === "prezenta") {
      sheetName = t("N-au venit la adunări");
      file = t("raport-prezenta");
      cols = [no, name, loc, { header: t("Adunări la care a fost convocat"), key: "lists", width: 16 }, { header: t("Telefon"), key: "phone", width: 16 }];
      rows = r.attendance.neverCame.map((x) => ({ nr: x.registryNo, name: x.fullName, loc: x.locality ?? "", lists: x.lists, phone: x.phone ?? "" }));
    } else if (tip === "dividende") {
      const year = Number(url.searchParams.get("an"));
      if (!Number.isInteger(year))
        return Response.json({ error: { code: "bad_request", message: t("Date invalide. Verifică câmpurile marcate.") } }, { status: 400 });
      // Members removed from the register since still received their money: name them too.
      const everyone = new Map((await listCommoners(ctx.orgId, { includeDeleted: true })).map((c) => [c.id, c]));
      sheetName = t("Dividende {year}", { year });
      file = t("dividende-{year}", { year });
      cols = [
        no,
        name,
        loc,
        { header: t("Brut ({unit})", { unit: t("lei") }), key: "gross", width: 14, numFmt: "#,##0.00" },
        { header: t("Impozit ({unit})", { unit: t("lei") }), key: "tax", width: 14, numFmt: "#,##0.00" },
        { header: t("Net ({unit})", { unit: t("lei") }), key: "net", width: 14, numFmt: "#,##0.00" },
      ];
      rows = dividendsPerMember(r.money, year)
        .map((x) => ({ x, c: everyone.get(x.commonerId) }))
        .sort((a, b) => (a.c?.registryNo ?? 0) - (b.c?.registryNo ?? 0))
        .map(({ x, c }) => ({ nr: c?.registryNo ?? "", name: c?.fullName ?? "", loc: c?.locality ?? "", gross: x.gross, tax: x.tax, net: x.net }));
    } else {
      return Response.json({ error: { code: "bad_request", message: t("Date invalide. Verifică câmpurile marcate.") } }, { status: 400 });
    }
  } else {
    return Response.json({ error: { code: "bad_request", message: t("Date invalide. Verifică câmpurile marcate.") } }, { status: 400 });
  }

  // Excel sheet names: max 31 chars, no []:*?/\
  const ws = wb.addWorksheet(sheetName.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || "Razes", {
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
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };

  await audit(db, ctx.orgId, ctx.user.id, "export", "xlsx", null, { what });
  const buf = await wb.xlsx.writeBuffer();
  const safe = file
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w-]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  void locale;
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${safe || "razes"}-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}
