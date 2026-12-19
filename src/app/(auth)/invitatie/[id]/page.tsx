import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { auth } from "@/server/auth";
import { db, schema } from "@/server/db";
import { applyInvitedTitles, hasMembership, pendingInvitationsFor } from "@/server/invitations";
import { getSession } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Invitație în obște"), robots: { index: false } };
}

/**
 * Every way an invitation link can be opened ends on a clear screen, never on an error page:
 * invalid/expired · not signed in (create account or sign in with the invited address) ·
 * signed in with another account (sign out and continue) · the right account (accept).
 */
export default async function InvitePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ eroare?: string }> }) {
  const { id } = await params;
  const { eroare } = await searchParams;
  const { t } = await getT();
  const self = `/invitatie/${id}`;

  const [inv] = await db
    .select({
      email: schema.invitation.email,
      status: schema.invitation.status,
      expiresAt: schema.invitation.expiresAt,
      orgName: schema.organization.name,
      inviter: schema.user.name,
    })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.invitation.organizationId))
    .innerJoin(schema.user, eq(schema.user.id, schema.invitation.inviterId))
    .where(eq(schema.invitation.id, id))
    .limit(1);

  if (!inv || inv.status !== "pending" || inv.expiresAt < new Date()) {
    return (
      <Screen title={t("Invitația nu mai este valabilă")}>
        <p className="mt-2 text-muted-foreground">
          {t("Linkul a expirat, a fost folosit deja sau invitația a fost anulată. Cereți persoanei care v-a invitat să vă trimită o invitație nouă.")}
        </p>
        <div className="mt-6">
          <Button variant="outline" render={<Link href="/" />}>
            {t("Mergi la prima pagină")}
          </Button>
        </div>
      </Screen>
    );
  }

  const intro = t("{inviter} v-a invitat să țineți împreună registrul obștii {org} pe Răzeș, pe adresa {email}.", {
    inviter: inv.inviter,
    org: inv.orgName,
    email: inv.email,
  });
  const s = await getSession();

  if (!s) {
    const q = `email=${encodeURIComponent(inv.email)}&next=${encodeURIComponent(self)}`;
    return (
      <Screen title={t("Invitație în {org}", { org: inv.orgName })}>
        <p className="mt-2 text-muted-foreground">{intro}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button render={<Link href={`/inregistrare?${q}`} />}>{t("Creează cont cu {email}", { email: inv.email })}</Button>
          <Button variant="outline" render={<Link href={`/autentificare?${q}`} />}>
            {t("Am deja cont")}
          </Button>
        </div>
      </Screen>
    );
  }

  if (s.user.email.toLowerCase() !== inv.email.toLowerCase()) {
    async function switchAccount() {
      "use server";
      await auth.api.signOut({ headers: await headers() });
      redirect(self);
    }
    return (
      <Screen title={t("Invitația este pentru alt cont")}>
        <p className="mt-2 text-muted-foreground">
          {t("Invitația a fost trimisă pe {invited}, dar acum sunteți conectat ca {current}. Deconectați-vă și intrați (sau creați cont) cu {invited}.", {
            invited: inv.email,
            current: s.user.email,
          })}
        </p>
        <form action={switchAccount} className="mt-6 flex flex-wrap gap-2">
          <Button type="submit">{t("Deconectează-te și continuă")}</Button>
          <Button variant="ghost" render={<Link href="/app" />}>
            {t("Rămân în contul meu")}
          </Button>
        </form>
      </Screen>
    );
  }

  // Everything waiting for this address (an inviter can invite to several commons at once): accepted together.
  const all = await pendingInvitationsFor(inv.email);
  const others = all.filter((i) => i.id !== id);
  const member = await hasMembership(s.user.id);

  async function accept() {
    "use server";
    const me = await getSession();
    if (!me) redirect(self);
    const h = await headers();
    // The others first, this one last: the commons from the link opened is the one the app shows afterwards.
    const pending = (await pendingInvitationsFor(me.user.email)).map((i) => i.id).filter((x) => x !== id);
    for (const other of pending) {
      try {
        await auth.api.acceptInvitation({ body: { invitationId: other }, headers: h });
      } catch (e) {
        console.error("[invite] accept (other) failed", e instanceof Error ? e.message : e);
      }
    }
    try {
      await auth.api.acceptInvitation({ body: { invitationId: id }, headers: h });
    } catch (e) {
      console.error("[invite] accept failed", e instanceof Error ? e.message : e);
      redirect(`${self}?eroare=acceptare`);
    }
    await applyInvitedTitles(me.user.id, me.user.email);
    redirect("/app");
  }

  return (
    <Screen title={t("Invitație în {org}", { org: inv.orgName })}>
      <p className="mt-2 text-muted-foreground">{intro}</p>
      {eroare && (
        <p className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-base text-destructive">
          {t("Nu am putut accepta invitația. Încercați din nou sau cereți o invitație nouă.")}
        </p>
      )}
      {others.length > 0 && (
        <div className="mt-4 rounded-md bg-brand-soft px-4 py-3 text-base">
          <div className="font-medium">{t("Sunteți invitat și în:")}</div>
          <ul className="mt-1 list-disc pl-5">
            {others.map((o) => (
              <li key={o.id}>{t("{org} (de {inviter})", { org: o.orgName, inviter: o.inviter })}</li>
            ))}
          </ul>
          <p className="mt-1 text-muted-foreground">{t("Le acceptați pe toate odată.")}</p>
        </div>
      )}
      <form action={accept} className="mt-6 space-y-4">
        <div className="flex gap-2">
          <Button type="submit">{others.length > 0 ? t("Acceptă invitațiile") : t("Acceptă invitația")}</Button>
          <Button variant="ghost" render={<Link href={member ? "/app" : "/app/start?fara-invitatie=1"} />}>
            {t("Mai târziu")}
          </Button>
        </div>
      </form>
    </Screen>
  );
}

function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}
