import "server-only";
import { hashPassword } from "better-auth/crypto";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { getLocale } from "@/i18n/server";
import { DEMO_DOMAIN } from "@/lib/demo-email";
import { parseQuota } from "@/lib/domain/shares";
import { todayIso } from "@/lib/format";
import { db, schema } from "../db";
import { listDecisions } from "../governance";
import {
  admitMembers,
  createAssembly,
  createDistribution,
  eligibleForRoll,
  getAssembly,
  getProfile,
  importCommoners,
  recordCorrection,
  recordInheritance,
  recordTransfer,
  removeMember,
  reverseMutation,
} from "../repo";
import { type EgalPlan, egalitarianPlan } from "./egalitarian-sample";
import { rng } from "./names";
import { type SharesPlan, sharesPlan } from "./sample-data";
import { at, pad, type Role, type SeedEvent, type SeedMember, type Team } from "./timeline";

/** Realistic example data for a commons, in the visitor's language, recorded in the user's name. */
export async function loadSampleData(orgId: string, userId: string | null) {
  const today = todayIso();
  const all = { president: userId, secretary: userId, accountant: userId, auditor: userId };
  if ((await getProfile(orgId))?.registerMode === "egalitarian") await seedEgalitarian(orgId, egalitarianPlan(today), all);
  else await seedShares(orgId, sharesPlan(await getLocale(), today), all);
}

type Who = Record<Role, string | null>;

const slug = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/\s+/).reverse().join(".");

/**
 * The commons' own team, as a real one has it: president and secretary manage the register, the accountant and the
 * auditor only read; a forest ranger is invited and has not answered yet. Demo-domain accounts without a password
 * (nobody can sign in as them), removed with the demo.
 */
async function createTeam(orgId: string, team: Team, onboarding: string): Promise<Who> {
  const short = orgId.slice(0, 8);
  const roles: Role[] = ["president", "secretary", "accountant", "auditor"];
  const users = roles.map((role) => ({
    id: crypto.randomUUID(),
    name: team[role].name,
    email: `${slug(team[role].name)}.${short}@${DEMO_DOMAIN}`,
    emailVerified: true,
    role: "user",
  }));
  await db.insert(schema.user).values(users);
  await db.insert(schema.member).values(
    roles.map((role, i) => ({
      id: crypto.randomUUID(),
      organizationId: orgId,
      userId: users[i].id,
      role: role === "president" || role === "secretary" ? "admin" : "member",
      jobTitle: team[role].jobTitle,
      createdAt: new Date(at(onboarding, `${pad(8 + i)}:00`)),
    })),
  );
  await db.insert(schema.invitation).values({
    id: crypto.randomUUID(),
    organizationId: orgId,
    email: `${team.invitee.email}.${short}@${DEMO_DOMAIN}`,
    role: "member",
    jobTitle: team.invitee.jobTitle,
    status: "pending",
    expiresAt: new Date(Date.now() + 5 * 86_400_000),
    inviterId: users[0].id,
    createdAt: new Date(Date.now() - 2 * 86_400_000),
  });
  return Object.fromEntries(roles.map((role, i) => [role, users[i].id])) as Who;
}

async function seedShares(orgId: string, plan: SharesPlan, who: Who) {
  await replay(orgId, who, plan.members, plan.events, 20260315);
  await seedGovernance(orgId, who.president);
  await seedArchive(orgId, who.president);
  await finishOnboarding(orgId);
}

/** Egalitarian example: four years of the owners' table, AGA one member – one vote, equal firewood and money. */
async function seedEgalitarian(orgId: string, plan: EgalPlan, who: Who) {
  await replay(orgId, who, plan.members, plan.events, 20260913);
  await seedGovernance(orgId, who.president);
  await seedArchive(orgId, who.president);
  await finishOnboarding(orgId);
}

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const addYears = (iso: string, years: number) => `${Number(iso.slice(0, 4)) + years}${iso.slice(4)}`;
const roDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/**
 * The leadership and the follow-up of the last assembly's decisions, so the demo shows both pages working: the president
 * is the chair of the last assembly held, one auditor's term ends in about six weeks (the dashboard warns), and the
 * previous president's term is in the history.
 */
async function seedGovernance(orgId: string, actor: string | null) {
  const today = todayIso();
  const closed = await db
    .select({ id: schema.assembly.id, heldAt: schema.assembly.heldAt, chair: schema.assembly.chair })
    .from(schema.assembly)
    .where(and(eq(schema.assembly.organizationId, orgId), eq(schema.assembly.status, "closed")))
    .orderBy(sql`${schema.assembly.heldAt} desc`);
  const people = await db
    .select({ id: schema.commoner.id, name: schema.commoner.fullName })
    .from(schema.commoner)
    .where(and(eq(schema.commoner.organizationId, orgId), eq(schema.commoner.status, "active"), sql`${schema.commoner.deletedAt} is null`))
    .orderBy(schema.commoner.registryNo)
    .limit(60);
  if (!closed.length || people.length < 12) return;
  const elected = closed[Math.min(2, closed.length - 1)].heldAt.slice(0, 10);
  const chair = closed[0].chair ?? people[0].name;
  const member = (i: number) => people.filter((p) => p.name !== chair)[i];
  const byName = (name: string) => people.find((p) => p.name === name)?.id ?? null;
  const term = { startDate: elected, endDate: addDays(addYears(elected, 4), -1), electedBy: `Hotărârea AGA din ${roDate(elected)}` };
  const rows = [
    { role: "president", personName: chair, commonerId: byName(chair), ...term },
    { role: "vice_president", personName: member(3).name, commonerId: member(3).id, ...term },
    { role: "council", personName: member(7).name, commonerId: member(7).id, ...term },
    { role: "council", personName: member(11).name, commonerId: member(11).id, ...term },
    // Elected at an extraordinary assembly years ago, for a term ending in about six weeks.
    {
      role: "auditor",
      personName: member(5).name,
      commonerId: member(5).id,
      startDate: addDays(addYears(today, -4), 42),
      endDate: addDays(today, 41),
      electedBy: `Hotărârea AGA din ${roDate(addDays(addYears(today, -4), 42))}`,
    },
    { role: "auditor", personName: member(9).name, commonerId: member(9).id, ...term },
    {
      role: "president",
      personName: member(1).name,
      commonerId: member(1).id,
      startDate: addYears(elected, -4),
      endDate: addDays(elected, -1),
      electedBy: `Hotărârea AGA din ${roDate(addYears(elected, -4))}`,
    },
  ];
  await db.insert(schema.boardMandate).values(rows.map((r) => ({ organizationId: orgId, ...r })));
  const groups = await listDecisions(orgId);
  const last = groups.find((g) => g.assembly.id === closed[0].id);
  // Earlier years' decisions were carried out long ago.
  const older = groups.filter((g) => g !== last).flatMap((g) => g.decisions.map((d) => d.id));
  if (older.length) await db.update(schema.agendaItem).set({ followStatus: "done", followUpdatedAt: new Date() }).where(inArray(schema.agendaItem.id, older));
  const follow = [
    { followStatus: "done", followOwner: "Consiliul de administrație", followNote: "Raportul a fost depus la dosarul obștii." },
    {
      followStatus: "in_progress",
      followOwner: chair,
      followDue: addDays(today, 30),
      followNote: "Consiliul se ocupă; revine cu un raport la ședința din ianuarie.",
    },
    { followStatus: "todo", followOwner: member(3).name, followDue: addDays(today, -10) },
  ];
  for (const [i, d] of (last?.decisions ?? []).slice(0, follow.length).entries())
    await db
      .update(schema.agendaItem)
      .set({ ...follow[i], followUpdatedAt: new Date() })
      .where(eq(schema.agendaItem.id, d.id));
  await db.insert(schema.auditLog).values({
    organizationId: orgId,
    actorId: actor,
    action: "create",
    entity: "mandate",
    entityId: null,
    data: { count: rows.length },
    at: new Date(`${elected}T18:00:00Z`),
  });
}

/**
 * A one-page PDF with plain text, so the demo archive opens like a real scan would. Latin-1 text only (the built-in
 * Helvetica): the sample pages are written without diacritics and say they are examples.
 */
function samplePdf(lines: string[]): Buffer {
  const esc = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[–—]/g, "-")
      .replace(/→/g, "->")
      .replace(/[^\x20-\x7e]/g, "?")
      .replace(/[\\()]/g, (c) => `\\${c}`);
  const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 18 : 12} Tf 72 ${760 - i * 26} Td (${esc(l)}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(text, "latin1")} >>\nstream\n${text}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

/** The archive: statute, court decision, an inheritance certificate next to the heir's share, the signed minutes. */
async function seedArchive(orgId: string, actor: string | null) {
  const [org] = await db.select({ name: schema.organization.name }).from(schema.organization).where(eq(schema.organization.id, orgId));
  const [lastClosed] = await db
    .select({ id: schema.assembly.id, title: schema.assembly.title, heldAt: schema.assembly.heldAt })
    .from(schema.assembly)
    .where(and(eq(schema.assembly.organizationId, orgId), eq(schema.assembly.status, "closed")))
    .orderBy(sql`${schema.assembly.heldAt} desc`)
    .limit(1);
  const [inheritance] = await db
    .select({ id: schema.mutation.id, docNumber: schema.mutation.docNumber, docDate: schema.mutation.docDate, summary: schema.mutation.summary })
    .from(schema.mutation)
    .where(and(eq(schema.mutation.organizationId, orgId), eq(schema.mutation.kind, "inheritance")))
    .orderBy(sql`${schema.mutation.effectiveDate} desc`)
    .limit(1);
  const [heir] = inheritance
    ? await db
        .select({ id: schema.shareEntry.commonerId })
        .from(schema.shareEntry)
        .where(and(eq(schema.shareEntry.mutationId, inheritance.id), gt(schema.shareEntry.deltaUnits, 0)))
        .limit(1)
    : [];
  const name = org?.name ?? "Obstea";
  const docs = [
    {
      title: "Statutul obștii",
      kind: "statute",
      docNumber: null,
      docDate: "2001-04-12",
      lines: [
        `STATUT - ${name}`,
        "EXEMPLU (document demonstrativ, fara valoare juridica)",
        "Capitolul I. Denumirea, sediul si scopul",
        "Capitolul II. Membrii, drepturile si cotele",
        "Capitolul III. Adunarea generala si cvorumul",
      ],
    },
    {
      title: "Sentința de înființare a obștii",
      kind: "court",
      docNumber: "1187/2001",
      docDate: "2001-06-12",
      lines: [
        "JUDECATORIA - SENTINTA CIVILA nr. 1187/2001",
        "EXEMPLU (document demonstrativ, fara valoare juridica)",
        `Admite cererea de inscriere a ${name}`,
        "in Registrul asociatiilor si fundatiilor.",
      ],
    },
    ...(inheritance
      ? [
          {
            title: `Certificat de moștenitor${inheritance.docNumber ? ` nr. ${inheritance.docNumber}` : ""}`,
            kind: "inheritance",
            docNumber: inheritance.docNumber,
            docDate: inheritance.docDate,
            commonerId: heir?.id ?? null,
            mutationId: inheritance.id,
            lines: [
              `CERTIFICAT DE MOSTENITOR${inheritance.docNumber ? ` nr. ${inheritance.docNumber}` : ""}`,
              "EXEMPLU (document demonstrativ, fara valoare juridica)",
              inheritance.summary,
              "Cotele mostenitorilor sunt trecute in registrul obstii.",
            ],
          },
        ]
      : []),
    ...(lastClosed
      ? [
          {
            title: `Proces-verbal semnat – ${lastClosed.title}`,
            kind: "minutes",
            docNumber: null,
            docDate: lastClosed.heldAt.slice(0, 10),
            assemblyId: lastClosed.id,
            lines: [
              `PROCES-VERBAL - ${lastClosed.title}`,
              "EXEMPLU (document demonstrativ, fara valoare juridica)",
              "Scanat dupa semnare: presedinte de sedinta si secretar.",
              "Lista de prezenta cu semnaturi se anexeaza.",
            ],
          },
        ]
      : []),
  ];
  for (const d of docs) {
    const data = samplePdf(d.lines);
    const [row] = await db
      .insert(schema.document)
      .values({
        organizationId: orgId,
        title: d.title,
        kind: d.kind,
        docNumber: d.docNumber,
        docDate: d.docDate,
        fileName: `${d.title
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^\w.-]+/g, "-")
          .toLowerCase()}.pdf`,
        mime: "application/pdf",
        size: data.length,
        commonerId: "commonerId" in d ? d.commonerId : null,
        mutationId: "mutationId" in d ? d.mutationId : null,
        assemblyId: "assemblyId" in d ? d.assemblyId : null,
        uploadedBy: actor,
      })
      .returning({ id: schema.document.id });
    await db.insert(schema.documentFile).values({ documentId: row.id, data });
  }
}

async function finishOnboarding(orgId: string) {
  await db
    .update(schema.commonsProfile)
    .set({ onboarding: { profile: true, registry: true, mutation: true, assembly: true, distribution: true } })
    .where(eq(schema.commonsProfile.organizationId, orgId));
}

/* ───────────── replaying the timeline ───────────── */

const MINUTE = 60_000;

/**
 * Records every event in date order with the app's own functions (same rules, same journal), then gives what each one
 * wrote the date it would have had. Nothing is dated in the future: an event planned for later today is moved back.
 */
async function replay(orgId: string, who: Who, members: SeedMember[], events: SeedEvent[], seed: number) {
  const r = rng(seed);
  const latest = Date.now() - 5 * MINUTE;
  const sorted = [...events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  let ids = new Map<number, string>();
  const refresh = async () => {
    const rows = await db
      .select({ id: schema.commoner.id, no: schema.commoner.registryNo })
      .from(schema.commoner)
      .where(and(eq(schema.commoner.organizationId, orgId), sql`${schema.commoner.deletedAt} is null`));
    ids = new Map(rows.map((x) => [x.no, x.id]));
  };
  const id = (no: number) => {
    const x = ids.get(no);
    if (!x) throw new Error(`demo seed: no member nr. ${no}`);
    return x;
  };
  let lastMutation: string | null = null;

  for (const e of sorted) {
    const when = new Date(Math.min(Date.parse(e.at), latest));
    const actor = who[e.by];
    let mutationId: string | null = null;
    switch (e.type) {
      case "import": {
        const res = await importCommoners(
          orgId,
          actor,
          members.map((m) => ({
            fullName: m.fullName,
            locality: m.locality,
            address: m.address,
            phone: m.phone,
            email: m.email ?? null,
            birthDate: m.birthDate ?? null,
            status: m.status ?? "active",
            units: m.units,
          })),
          { effectiveDate: e.date, doc: e.doc, summary: e.summary },
        );
        mutationId = res.mutationId;
        await refresh();
        const notes = members.flatMap((m, i) => (m.notes ? [{ id: id(i + 1), notes: m.notes }] : []));
        await bulk(
          "commoner",
          "notes = v.notes",
          notes.map((n) => sql`(${n.id}::text, ${n.notes}::text)`),
          "id, notes",
        );
        break;
      }
      case "inheritance": {
        const heirs = e.heirs.map((h) => {
          const quota = parseQuota(h.q);
          if (!quota) throw new Error(`demo seed: bad quota ${h.q}`);
          return { existingId: h.no ? id(h.no) : null, fullName: h.no ? null : (h.name ?? null), quota, quotaLabel: h.q };
        });
        mutationId = (await recordInheritance(orgId, actor, { deceasedId: id(e.no), deathDate: e.deathDate, effectiveDate: e.deathDate, doc: e.doc, heirs }))
          .mutationId;
        await refresh();
        break;
      }
      case "transfer": {
        const units = Math.round((await balance(id(e.from))) * e.part);
        mutationId = (
          await recordTransfer(orgId, actor, {
            fromId: id(e.from),
            toId: e.to ? id(e.to) : null,
            toName: e.toName ?? null,
            toLocality: await localityOf(id(e.from)),
            units,
            effectiveDate: e.date,
            doc: e.doc,
          })
        ).mutationId;
        if (e.toName) await refresh();
        break;
      }
      case "correction": {
        const newUnits = (await balance(id(e.no))) + e.addUnits;
        mutationId = (await recordCorrection(orgId, actor, { commonerId: id(e.no), newUnits, effectiveDate: e.date, doc: e.doc })).mutationId;
        break;
      }
      case "reverseLast": {
        if (!lastMutation) throw new Error("demo seed: nothing to reverse");
        const { reversalId } = await reverseMutation(orgId, actor, lastMutation);
        await db.update(schema.mutation).set({ effectiveDate: e.date, createdAt: when }).where(eq(schema.mutation.id, reversalId));
        await refresh();
        break;
      }
      case "status": {
        await db
          .update(schema.commoner)
          .set({ status: e.status, notes: e.notes, ...(e.deathDate ? { deathDate: e.deathDate } : {}) })
          .where(and(eq(schema.commoner.organizationId, orgId), eq(schema.commoner.id, id(e.no))));
        await db.insert(schema.auditLog).values({ organizationId: orgId, actorId: actor, action: "update", entity: "commoner", entityId: id(e.no), at: when });
        break;
      }
      case "admission":
        mutationId = (await admitMembers(orgId, actor, { ids: e.nos.map(id), effectiveDate: e.date, doc: e.doc })).mutationId;
        break;
      case "removal":
        mutationId = (
          await removeMember(orgId, actor, {
            id: id(e.no),
            reason: e.reason,
            deathDate: e.reason === "death" ? e.date : null,
            effectiveDate: e.date,
            doc: e.doc,
          })
        ).mutationId;
        break;
      case "assembly": {
        const a = await createAssembly(orgId, actor, { title: e.title, kind: e.kind, heldAt: e.heldAt, location: e.location, call: e.call, agenda: e.agenda });
        await db.update(schema.assembly).set({ createdAt: when }).where(eq(schema.assembly.id, a.id));
        if (e.held) await hold(orgId, a.id, e.heldAt, e.held, r, who.president);
        break;
      }
      case "distribution": {
        const total = e.total ?? (e.perMember ?? 0) * (await eligibleForRoll(orgId)).length;
        const d = await createDistribution(orgId, actor, {
          title: e.title,
          kind: e.kind,
          total,
          basis: e.basis,
          cap: e.cap ?? null,
          taxPct: e.taxPct,
          decidedBy: e.decidedBy,
        });
        await db.update(schema.distribution).set({ createdAt: when }).where(eq(schema.distribution.id, d.id));
        if (e.finalAt) {
          await db.update(schema.distribution).set({ status: "final" }).where(eq(schema.distribution.id, d.id));
          await db.insert(schema.auditLog).values({
            organizationId: orgId,
            actorId: actor,
            action: "finalize",
            entity: "distribution",
            entityId: d.id,
            at: new Date(Math.min(Date.parse(e.finalAt), latest)),
          });
        }
        if (e.deliver) await deliver(d.id, e.deliver, r);
        break;
      }
      case "journal":
        await db.insert(schema.auditLog).values({
          organizationId: orgId,
          actorId: actor,
          action: e.action,
          entity: e.entity,
          entityId: e.entity === "organization" ? orgId : null,
          data: e.data ?? null,
          at: when,
        });
        break;
    }
    if (mutationId) {
      await db.update(schema.mutation).set({ createdAt: when }).where(eq(schema.mutation.id, mutationId));
      lastMutation = mutationId;
    }
    // The journal lines the app just wrote for this event get the event's date too.
    await db
      .update(schema.auditLog)
      .set({ at: when })
      .where(and(eq(schema.auditLog.organizationId, orgId), sql`${schema.auditLog.at} > now() - interval '10 minutes'`));
  }
}

async function balance(commonerId: string) {
  const [x] = await db
    .select({ s: sql<number>`coalesce(sum(${schema.shareEntry.deltaUnits}), 0)`.mapWith(Number) })
    .from(schema.shareEntry)
    .where(eq(schema.shareEntry.commonerId, commonerId));
  return x?.s ?? 0;
}

async function localityOf(commonerId: string) {
  const [x] = await db.select({ l: schema.commoner.locality }).from(schema.commoner).where(eq(schema.commoner.id, commonerId));
  return x?.l ?? null;
}

/** One `update … from (values …)` per 400 rows: a demo opens in seconds even with hundreds of members. */
async function bulk(table: "commoner" | "assembly_roll" | "allocation", set: string, rows: ReturnType<typeof sql>[], columns: string) {
  for (let i = 0; i < rows.length; i += 400)
    await db.execute(
      sql`update ${sql.raw(table)} t set ${sql.raw(set)} from (values ${sql.join(rows.slice(i, i + 400), sql`, `)}) as v(${sql.raw(columns)}) where t.id = v.id`,
    );
}

/**
 * How likely each member is to come to an assembly: some never come, most come now and then, some always. The same
 * person behaves the same way every year, so the attendance report finds the ones who never came.
 */
function propensity(registryNo: number) {
  const x = rng(registryNo * 7919)();
  return x < 0.1 ? 0.06 : x < 0.58 ? 0.85 : 1.4;
}

/** An assembly that was held: who came (some by proxy), when they signed in, how they voted, closed by the president. */
async function hold(
  orgId: string,
  assemblyId: string,
  heldAt: string,
  h: NonNullable<Extract<SeedEvent, { type: "assembly" }>["held"]>,
  r: () => number,
  closer: string | null,
) {
  const a = await getAssembly(orgId, assemblyId);
  if (!a) return;
  const present = a.roll.filter((p) => r() < Math.min(0.97, h.turnout * propensity(p.registryNo)));
  const opens = Date.parse(at(heldAt, "09:35"));
  await bulk(
    "assembly_roll",
    "presence = v.presence, proxy_name = v.proxy, checked_in_at = v.at::timestamptz",
    present.map((p) => {
      // A proxy is another member of the commons (never the person themselves).
      const proxy = r() < 0.15 ? a.roll[(a.roll.indexOf(p) + 1 + Math.floor(r() * (a.roll.length - 1))) % a.roll.length].fullName : null;
      // Most people arrive in the half hour before the start, a few late.
      const time = new Date(opens + Math.floor(r() ** 1.6 * 80) * MINUTE).toISOString();
      return sql`(${p.id}::text, ${proxy ? "proxy" : "present"}::text, ${proxy}::text, ${time}::text)`;
    }),
    "id, presence, proxy, at",
  );
  const votes = a.items.flatMap((item, i) =>
    present.map((p) => {
      const x = r();
      const pFor = h.pFor[i] ?? 0.8;
      return { organizationId: orgId, agendaItemId: item.id, commonerId: p.commonerId, choice: x < pFor ? "for" : x < pFor + 0.09 ? "abstain" : "against" };
    }),
  );
  for (let i = 0; i < votes.length; i += 500) await db.insert(schema.vote).values(votes.slice(i, i + 500));
  await db
    .update(schema.assembly)
    .set({ status: "closed", closedAt: new Date(h.closedAt), chair: h.chair, secretary: h.secretary })
    .where(eq(schema.assembly.id, assemblyId));
  await db
    .insert(schema.auditLog)
    .values({ organizationId: orgId, actorId: closer, action: "close", entity: "assembly", entityId: assemblyId, at: new Date(h.closedAt) });
}

/** Firewood handed over / money paid between two dates, to most members; only what is already in the past. */
async function deliver(distributionId: string, w: { from: string; to: string; rate: number }, r: () => number) {
  const rows = await db.select({ id: schema.allocation.id }).from(schema.allocation).where(eq(schema.allocation.distributionId, distributionId));
  const from = Date.parse(at(w.from, "08:00"));
  const span = Math.max(0, Date.parse(at(w.to, "08:00")) - from);
  const until = Date.now() - 86_400_000;
  const done: ReturnType<typeof sql>[] = [];
  for (const row of rows) {
    const take = r() < w.rate;
    const day = from + Math.floor(r() * (span / 86_400_000 + 1)) * 86_400_000 + Math.floor(r() * 9 * 60) * MINUTE;
    if (take && day <= until) done.push(sql`(${row.id}::text, ${new Date(day).toISOString()}::text)`);
  }
  await bulk("allocation", "delivered_at = v.at::timestamptz", done, "id, at");
}

/* ───────────── the public read-only demo (DEMO_READONLY=true) ───────────── */

/** The visitor of the read-only demo: a colleague with read access in both example commons. */
export const DEMO_VISITOR_EMAIL = `vizitator@${DEMO_DOMAIN}`;

/**
 * Loads the two example commons (a composesorat on shares and an egalitarian obște) with their teams, years of register
 * changes, assemblies, distributions and archive, and a visitor account that only reads. Runs at start on an empty
 * (in-memory) database; on later starts only the visitor's password changes. Returns how to sign the visitor in.
 */
export async function seedReadonlyDemo(): Promise<{ email: string; password: string }> {
  const password = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
  const hash = await hashPassword(password);
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, DEMO_VISITOR_EMAIL)).limit(1);
  if (existing) {
    await db
      .update(schema.account)
      .set({ password: hash })
      .where(and(eq(schema.account.userId, existing.id), eq(schema.account.providerId, "credential")));
    return { email: DEMO_VISITOR_EMAIL, password };
  }
  const today = todayIso();
  const shares = sharesPlan("ro", today);
  const egal = egalitarianPlan(today);
  const visitorId = crypto.randomUUID();
  await db.insert(schema.user).values({ id: visitorId, name: "Vizitator demo", email: DEMO_VISITOR_EMAIL, emailVerified: true, role: "user" });
  await db.insert(schema.account).values({ id: crypto.randomUUID(), accountId: visitorId, providerId: "credential", userId: visitorId, password: hash });
  for (const kind of ["shares", "egalitarian"] as const) {
    const orgId = crypto.randomUUID();
    const p = kind === "egalitarian" ? egal : shares.text;
    await db.insert(schema.organization).values({ id: orgId, name: p.orgName, slug: `demo-${kind}` });
    await db.insert(schema.commonsProfile).values({
      organizationId: orgId,
      kind: kind === "egalitarian" ? "obste" : "composesorat",
      legalName: p.legalName,
      county: p.county,
      locality: p.locality,
      cif: "RO-DEMO",
      registryInfo: p.registryInfo,
      forestOffice: p.forestOffice,
      registerMode: kind,
      shareUnit: p.shareUnit,
      shareDecimals: kind === "egalitarian" ? 0 : 2,
      votingMode: kind === "egalitarian" ? "equal" : "weighted",
      quorumBasis: kind === "egalitarian" ? "members" : "shares",
      quorumPct: 51,
      secondCallQuorumPct: 0,
      isDemo: true,
      onboarding: { profile: true },
    });
    if (kind === "egalitarian") await seedEgalitarian(orgId, egal, await createTeam(orgId, egal.team, egal.onboarding));
    else await seedShares(orgId, shares, await createTeam(orgId, shares.text.team, shares.onboarding));
    // The visitor reads; the shares commons comes first (the one the demo opens on).
    await db.insert(schema.member).values({
      id: crypto.randomUUID(),
      organizationId: orgId,
      userId: visitorId,
      role: "member",
      jobTitle: "Vizitator",
      createdAt: new Date(Date.now() + (kind === "shares" ? 0 : 1000)),
    });
  }
  return { email: DEMO_VISITOR_EMAIL, password };
}
