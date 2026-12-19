"use client";
import { CalendarPlusIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Field } from "@/components/registry/add-members";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/i18n/client";
import { majorityLabel } from "@/i18n/ro";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { createAssemblyAction } from "@/server/actions/assemblies";

type Item = { key: number; title: string; majority: "simple" | "absolute" | "two_thirds" };

export function NewAssemblyButton({
  defaultOpen,
  quorumPct,
  egalitarian,
  openDecisions = 0,
}: {
  defaultOpen?: boolean;
  quorumPct: number;
  egalitarian?: boolean;
  /** Adopted decisions not carried out yet: the agenda then opens with the report on them. */
  openDecisions?: number;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(!!defaultOpen);
  const [pending, start] = useTransition();
  const year = new Date().getFullYear();
  const [v, setV] = useState({
    title: t("Adunarea generală ordinară {year}", { year: year + 1 }),
    kind: "ordinary" as "ordinary" | "extraordinary",
    heldAt: "",
    location: "",
    call: "first" as "first" | "second",
  });
  const [items, setItems] = useState<Item[]>([
    ...(openDecisions > 0 ? [{ key: 0, title: t("Informare privind stadiul hotărârilor adunărilor anterioare"), majority: "simple" as const }] : []),
    { key: 1, title: t("Aprobarea raportului consiliului de administrație pe {year}", { year }), majority: "simple" },
    { key: 2, title: t("Aprobarea bugetului de venituri și cheltuieli {year}", { year: year + 1 }), majority: "simple" },
    { key: 3, title: t("Împărțirea lemnelor de foc {year}", { year: year + 1 }), majority: "simple" },
    ...(egalitarian
      ? [
          {
            key: 4,
            title: t("Aprobarea tabelului proprietarilor actualizat pe {year} (intrări la 18 ani și ieșiri)", { year }),
            majority: "simple" as const,
          },
        ]
      : []),
  ]);
  function close() {
    setOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("nou")) router.replace(url.pathname);
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CalendarPlusIcon /> {t("Convoacă adunarea")}
      </Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-[48.5714rem]">
          <DialogHeader>
            <DialogTitle>{t("Convoacă o adunare generală")}</DialogTitle>
            <DialogDescription>
              {egalitarian
                ? t(
                    "Lista de prezență se face din membrii înscriși pe tabelul proprietarilor, la momentul convocării. Un membru, un vot; cvorum la prima convocare: {pct} % din membri (din Setări).",
                    { pct: quorumPct },
                  )
                : t("Lista de prezență se face din membrii activi cu cote, la momentul convocării. Cvorum la prima convocare: {pct} % (din Setări).", {
                    pct: quorumPct,
                  })}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await createAssemblyAction({ ...v, agenda: items.filter((i) => i.title.trim()).map(({ title, majority }) => ({ title, majority })) });
                if (!r.ok) return void showError(r.error);
                toast.success(t("Adunarea a fost convocată. Lista de prezență este gata."));
                router.push(`/app/adunari/${r.data.id}`);
              });
            }}
          >
            <Field label={t("Titlu")} id="t" required value={v.title} onChange={(x) => setV({ ...v, title: x })} />
            <div className="grid grid-cols-3 gap-3 mobile:grid-cols-1">
              <Field label={t("Data")} id="d" type="date" required value={v.heldAt} onChange={(x) => setV({ ...v, heldAt: x })} />
              <div className="space-y-1.5">
                <Label htmlFor="k">{t("Tip")}</Label>
                <select
                  id="k"
                  value={v.kind}
                  onChange={(e) => setV({ ...v, kind: e.target.value as typeof v.kind })}
                  className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
                >
                  <option value="ordinary">{t("Ordinară")}</option>
                  <option value="extraordinary">{t("Extraordinară")}</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c">{t("Convocarea")}</Label>
                <select
                  id="c"
                  value={v.call}
                  onChange={(e) => setV({ ...v, call: e.target.value as typeof v.call })}
                  className="h-11 w-full rounded-md border border-input bg-background px-2 text-[1rem]"
                >
                  <option value="first">{t("Prima convocare")}</option>
                  <option value="second">{t("A doua convocare")}</option>
                </select>
              </div>
            </div>
            <Field label={t("Locul")} id="l" value={v.location} onChange={(x) => setV({ ...v, location: x })} placeholder={t("ex. Căminul cultural")} />
            <div className="space-y-2">
              {items.map((it, i) => (
                <div
                  key={it.key}
                  className="grid grid-cols-[1.5rem_1fr_14rem_3rem] items-end gap-2 mobile:grid-cols-[1.5rem_minmax(0,1fr)_3rem] mobile:gap-y-3 mobile:rounded-lg mobile:bg-sidebar mobile:p-3 mobile:[&>label:nth-of-type(2)]:col-start-2 mobile:[&>label:nth-of-type(2)]:row-start-2"
                >
                  <span className="pb-2 text-right text-base tabular text-muted-foreground">{i + 1}.</span>
                  <label htmlFor={`agenda-${it.key}`} className="space-y-1 font-medium">
                    {t("Ordinea de zi")}
                    <Input
                      id={`agenda-${it.key}`}
                      value={it.title}
                      onChange={(e) => setItems(items.map((x) => (x.key === it.key ? { ...x, title: e.target.value } : x)))}
                    />
                  </label>
                  <label className="grid gap-1 font-medium">
                    {t("Majoritatea necesară")}
                    <select
                      aria-label={t("Majoritatea necesară")}
                      value={it.majority}
                      onChange={(e) => setItems(items.map((x) => (x.key === it.key ? { ...x, majority: e.target.value as Item["majority"] } : x)))}
                      className="h-11 rounded-md border border-input bg-background px-2 text-base"
                    >
                      {Object.entries(majorityLabel).map(([k, l]) => (
                        <option key={k} value={k}>
                          {t(l)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("Scoate punctul")}
                    onClick={() => setItems(items.filter((x) => x.key !== it.key))}
                  >
                    <TrashIcon />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setItems([...items, { key: Date.now(), title: "", majority: "simple" }])}>
                <PlusIcon /> {t("Punct nou")}
              </Button>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={close}>
                {t("Renunță")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? t("Se convoacă…") : t("Convoacă și fă lista de prezență")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
