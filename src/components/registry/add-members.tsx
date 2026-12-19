"use client";
import { CheckCircleIcon, CopyIcon, FileXlsIcon, UserPlusIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LocalityPicker } from "@/components/ui/place-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLocale, useT } from "@/i18n/client";
import { statusLabel } from "@/i18n/ro";
import { plural } from "@/i18n/translate";
import { isAdultOn, parseBirthDate } from "@/lib/domain/egalitarian";
import { formatShare } from "@/lib/domain/shares";
import { fmtDate } from "@/lib/format";
import { buildRows, type Field as ColumnField, detectColumns, FIELDS, gridFromText } from "@/lib/import-map";
import { type Member, planUpdates, UPDATE_FIELD_LABEL } from "@/lib/member-update";
import { toast } from "@/lib/toast";
import { showError } from "@/lib/toast-result";
import { cn } from "@/lib/utils";
import { reverseAction } from "@/server/actions/mutations";
import { addMemberAction, existingMembersAction, importMembersAction, updateMembersFromSheetAction } from "@/server/actions/registry";

/** Every column the import understands, in a realistic order (Procent is shown but recalculated by Răzeș). */
const EXAMPLE = {
  ro: `Nr\tNume\tLocalitate\tCotă\tProcent\tStare\tTelefon\tEmail\tAdresă
1\tMoldovan Ioan\tValea Brazilor\t2,5\t0,29%\tActiv\t0740 123 456\t\tStr. Principală 12
2\tPop Maria\tPoiana Mare\t1,75\t0,20%\tActiv\t\tmaria.pop@exemplu.ro\tNr. 45
3\tBârsan Vasile\tValea Brazilor\t4\t0,47%\tDecedat\t\t\tStr. Morii 3
4\tStan Elena\tPoiana Mare\t3\t0,35%\tSuccesiune în curs\t0745 987 654\t\t`,
  hu: `Sz.\tNév\tTelepülés\tArányrész\tSzázalék\tÁllapot\tTelefon\tE-mail\tCím
1\tKovács István\tFenyőpatak\t2,5\t0,29%\tActiv\t0740 123 456\t\tFő utca 12
2\tSzékely Mária\tNagymező\t1,75\t0,20%\tActiv\t\tmaria@pelda.ro\t45. szám
3\tBalázs Ferenc\tFenyőpatak\t4\t0,47%\tDecedat\t\t\tMalom utca 3
4\tGál Ilona\tNagymező\t3\t0,35%\tSuccesiune în curs\t0745 987 654\t\t`,
};

/** Egalitarian commons: no share column; the birth date decides who is already on the table (18+). */
const EXAMPLE_EGAL = {
  ro: `Nr\tNume\tLocalitate\tData nașterii\tTelefon\tEmail\tAdresă
1\tPopa Ion\tNăruja\t14.03.1962\t0740 123 456\t\tNr. 12
2\tStan Elena\tNereju\t02.11.1975\t\telena.stan@exemplu.ro\tNr. 45
3\tCiobotaru Andrei\tNăruja\t21.06.2009\t\t\tNr. 7`,
  hu: `Sz.\tNév\tTelepülés\tSzületési dátum\tTelefon\tE-mail\tCím
1\tKovács István\tFenyőpatak\t14.03.1962\t0740 123 456\t\tFő utca 12
2\tSzékely Mária\tNagymező\t02.11.1975\t\tmaria@pelda.ro\t45. szám
3\tBalázs Ferenc\tFenyőpatak\t21.06.2009\t\t\tMalom utca 3`,
};

const SHEET = /\.(xlsx|csv|txt|tsv)$/i;
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const select = "h-10 w-full rounded-md border border-input bg-background px-2 text-base";

export function AddMembersButton({ unit, defaultOpen = false, egalitarian = false }: { unit: string; defaultOpen?: boolean; egalitarian?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlusIcon /> {t("Adaugă membri")}
      </Button>
      <AddMembersDialog open={open} onOpenChange={setOpen} unit={unit} egalitarian={egalitarian} />
    </>
  );
}

const EMPTY_ONE = { fullName: "", locality: "", address: "", phone: "", email: "", shares: "", birthDate: "", status: "active" };

export function AddMembersDialog({
  open,
  onOpenChange,
  unit,
  egalitarian = false,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  unit: string;
  egalitarian?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [reading, startReading] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [upload, setUpload] = useState<{ file: string; sheets: { name: string; grid: string[][] }[] } | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [fields, setFields] = useState<ColumnField[]>([]);
  const [headerRow, setHeaderRow] = useState(-1);
  const [docNumber, setDocNumber] = useState("");
  const [docDate, setDocDate] = useState("");
  const [one, setOne] = useState(EMPTY_ONE);
  const [existing, setExisting] = useState<{ members: Member[]; takenNos: Set<number> } | null>(null);
  const [withDuplicates, setWithDuplicates] = useState(false);
  // "add": new members; "update": fill in / correct the members already in the register, matched by number.
  const [mode, setMode] = useState<"add" | "update">("add");
  const [overwrite, setOverwrite] = useState(false);
  // The members already in the commons, read once per opening, so new rows that repeat one of them are flagged.
  useEffect(() => {
    if (!open) return;
    let live = true;
    existingMembersAction().then((r) => {
      if (live && r.ok) setExisting({ members: r.data.members, takenNos: new Set(r.data.takenNos) });
    });
    return () => {
      live = false;
    };
  }, [open]);
  const today = new Date().toISOString().slice(0, 10);
  const example = (egalitarian ? EXAMPLE_EGAL : EXAMPLE)[locale];

  // The grid comes from the uploaded file (chosen sheet) or from the pasted text; the columns are guessed again for every new grid.
  const grid = useMemo(() => (upload ? (upload.sheets[sheetIdx]?.grid ?? []) : text.trim() ? gridFromText(text) : []), [upload, sheetIdx, text]);
  useEffect(() => {
    const d = detectColumns(grid, { egalitarian });
    setFields(d.fields);
    setHeaderRow(d.headerRow);
  }, [grid, egalitarian]);
  const rows = useMemo(
    () =>
      grid.length
        ? mode === "update"
          ? buildRows(grid, { fields, headerRow, egalitarian, update: true })
          : buildRows(grid, { fields, headerRow, egalitarian, existing: existing?.members, existingNos: existing?.takenNos })
        : [],
    [grid, fields, headerRow, egalitarian, existing, mode],
  );
  const clean = rows.filter((r) => r.errors.length === 0);
  const duplicates = clean.filter((r) => r.duplicateOf || r.repeatOfRow);
  const inFile = duplicates.filter((r) => !r.duplicateOf).length;
  const identicalDuplicates = duplicates.filter((r) => r.duplicateOf?.identical).length;
  const valid = withDuplicates ? clean : clean.filter((r) => !r.duplicateOf && !r.repeatOfRow);
  const invalid = rows.length - clean.length;
  const minorsCount = egalitarian ? valid.filter((r) => !isAdultOn(parseBirthDate(r.birthDate), today)).length : 0;
  const totalUnits = valid.reduce((a, r) => a + r.units, 0);
  const width = Math.max(0, ...grid.map((r) => r.length));
  const sample = (col: number) =>
    grid
      .slice(headerRow + 1)
      .map((r) => r[col] ?? "")
      .filter(Boolean)
      .slice(0, 2)
      .join(" · ");
  const choices = (Object.keys(FIELDS) as ColumnField[]).filter(
    (f) =>
      !(egalitarian && (f === "shares" || f === "sharesOl" || f === "sharesAri" || f === "status" || f === "percent")) && !(!egalitarian && f === "birthDate"),
  );

  function close() {
    onOpenChange(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("adauga")) {
      url.searchParams.delete("adauga");
      router.replace(url.pathname + url.search);
    }
  }

  function reset() {
    setText("");
    setUpload(null);
    setSheetIdx(0);
    if (fileRef.current) fileRef.current.value = "";
  }

  function readFile(f: File | undefined) {
    if (!f) return;
    if (!SHEET.test(f.name)) return void showError(t("Alegeți un fișier Excel (.xlsx) sau CSV."));
    startReading(async () => {
      const body = new FormData();
      body.append("file", f);
      let r: { ok: boolean; error?: string; sheets?: { name: string; grid: string[][] }[] };
      try {
        r = await (await fetch("/api/registry/spreadsheet", { method: "POST", body })).json();
      } catch {
        r = { ok: false, error: t("Fișierul nu a putut fi citit. Încercați din nou.") };
      }
      if (!r.ok || !r.sheets) return void showError(r.error ?? t("Fișierul nu a putut fi citit. Încercați din nou."));
      setText("");
      setSheetIdx(0);
      setUpload({ file: f.name, sheets: r.sheets });
    });
  }

  function doImport() {
    start(async () => {
      const r = await importMembersAction({
        rows: valid.map((v) => ({
          registryNo: v.duplicateOf && v.registryNo === v.duplicateOf.registryNo ? null : v.registryNo,
          fullName: v.fullName,
          locality: v.locality,
          address: v.address,
          phone: v.phone,
          email: v.email,
          status: v.status,
          shares: v.shares,
          birthDate: v.birthDate,
        })),
        docNumber,
        docDate,
      });
      if (!r.ok) return void showError(r.error);
      const mutationId = r.data.mutationId;
      toast.success(
        plural(locale, r.data.count, "Am înscris 1 membru în registru.", "Am înscris {n} membri în registru.", "Am înscris {n} de membri în registru."),
        {
          duration: 20000,
          description: t("Dacă datele nu au intrat cum trebuie, anulați importul și încercați din nou: numerele rămân libere."),
          action: {
            label: t("Anulează importul"),
            onClick: async () => {
              const u = await reverseAction(mutationId);
              if (!u.ok) return void showError(u.error);
              toast.success(t("Importul a fost anulat. Puteți importa din nou lista corectată."));
              router.refresh();
            },
          },
        },
      );
      reset();
      close();
      router.refresh();
    });
  }

  function addOne(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await addMemberAction({
        ...one,
        status: egalitarian ? undefined : (one.status as "active" | "deceased" | "succession" | "suspended"),
      });
      if (!r.ok) return void showError(r.error);
      toast.success(t("{name} a fost înscris în registru.", { name: one.fullName }));
      setOne(EMPTY_ONE);
      close();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[60rem]">
        <DialogHeader>
          <DialogTitle>{egalitarian ? t("Adaugă membri pe tabel") : t("Adaugă membri în registru")}</DialogTitle>
          <DialogDescription>{t("Fiecare înscriere apare în schimbările din registru, cu actul pe baza căruia s-a făcut.")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="paste" className="mt-1">
          <TabsList>
            <TabsTrigger value="paste">{t("Introduc datele din Excel")}</TabsTrigger>
            <TabsTrigger value="one">{t("Un singur membru")}</TabsTrigger>
          </TabsList>
          <TabsContent value="paste" className="mt-4 space-y-4">
            {(existing?.members.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-base" role="radiogroup" aria-label={t("Ce faceți cu tabelul")}>
                <label className="flex items-center gap-2">
                  <input type="radio" name="mode" className="size-4 accent-[var(--brand)]" checked={mode === "add"} onChange={() => setMode("add")} />
                  {t("Adaug membri noi")}
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="mode" className="size-4 accent-[var(--brand)]" checked={mode === "update"} onChange={() => setMode("update")} />
                  {t("Actualizez membrii existenți (după Nr.)")}
                </label>
              </div>
            )}
            <p className={cn("text-base text-muted-foreground", mode === "update" && "hidden")}>
              {egalitarian
                ? t(
                    "Coloanele pe care le poate avea tabelul: Nr., Nume, Localitate, Data nașterii, Telefon, Email, Adresă. Obligatoriu este doar Numele. Cine are sub 18 ani apare ca minor și intră pe tabel la majorat.",
                  )
                : t(
                    "Coloanele pe care le poate avea tabelul: Nr., Nume, Localitate, Cotă în {unit}, Procent, Stare, Telefon, Email, Adresă. Obligatorii sunt doar Numele și Cota. Procentul îl calculează Răzeș, iar Starea poate fi Activ, Decedat, Succesiune în curs sau Suspendat.",
                    { unit },
                  )}{" "}
              <button
                type="button"
                className="underline underline-offset-2"
                onClick={() => {
                  setUpload(null);
                  setText(example);
                }}
              >
                {t("Pune un exemplu")}
              </button>
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.csv,.txt,.tsv"
                className="sr-only"
                id="members-file"
                onChange={(e) => readFile(e.target.files?.[0])}
              />
              <Button type="button" variant="outline" disabled={reading} onClick={() => fileRef.current?.click()}>
                <FileXlsIcon /> {reading ? t("Se citește fișierul…") : t("Încărcați fișierul Excel (.xlsx sau .csv)")}
              </Button>
              {upload && (
                <span className="flex flex-wrap items-center gap-2 text-base">
                  <span className="font-medium">{upload.file}</span>
                  {upload.sheets.length > 1 && (
                    <select aria-label={t("Foaia")} className={cn(select, "w-auto")} value={sheetIdx} onChange={(e) => setSheetIdx(Number(e.target.value))}>
                      {upload.sheets.map((sh, i) => (
                        <option key={sh.name} value={i}>
                          {t("Foaia")}: {sh.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button type="button" className="text-muted-foreground underline underline-offset-2" onClick={reset}>
                    {t("Alt fișier")}
                  </button>
                </span>
              )}
            </div>

            {!upload && (
              <div className="space-y-1.5">
                <Label htmlFor="paste">{t("sau lipiți aici coloanele copiate din Excel")}</Label>
                <Textarea id="paste" value={text} onChange={(e) => setText(e.target.value)} placeholder={example} className="h-36 font-mono text-base" />
              </div>
            )}

            {grid.length > 0 && width > 0 && (
              <section className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-medium">{t("Ce conține fiecare coloană")}</div>
                  <label className="flex items-center gap-2 text-base">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--brand)]"
                      checked={headerRow >= 0}
                      onChange={(e) => setHeaderRow(e.target.checked ? Math.max(0, detectColumns(grid, { egalitarian }).headerRow) : -1)}
                    />
                    {t("Primul rând conține titlurile coloanelor")}
                  </label>
                </div>
                <p className="text-base text-muted-foreground">
                  {t("Coloanele pot fi în orice ordine. Dacă Răzeș nu a recunoscut corect o coloană, alegeți dumneavoastră ce conține.")}
                </p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2">
                  {Array.from({ length: width }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: columns are positional
                    <div key={i} className="rounded-md border border-border px-2.5 py-2">
                      <Label htmlFor={`col-${i}`} className="truncate text-base">
                        {t("Coloana {c}", { c: letter(i) })}
                        {headerRow >= 0 && grid[headerRow]?.[i] ? `: ${grid[headerRow][i]}` : ""}
                      </Label>
                      <select
                        id={`col-${i}`}
                        className={cn(select, "mt-1")}
                        value={choices.includes(fields[i]) ? fields[i] : "ignore"}
                        onChange={(e) => setFields((f) => Object.assign([...f], { [i]: e.target.value as ColumnField }))}
                      >
                        {choices.map((f) => (
                          <option key={f} value={f}>
                            {f === "shares" ? t("Cotă ({unit})", { unit }) : t(FIELDS[f])}
                          </option>
                        ))}
                      </select>
                      <div className="mt-1 truncate text-xs text-muted-foreground">{sample(i) || "—"}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {mode === "update" && grid.length > 0 && (
              <UpdatePreview
                rows={rows}
                members={existing?.members ?? []}
                egalitarian={egalitarian}
                overwrite={overwrite}
                setOverwrite={setOverwrite}
                onDone={() => {
                  reset();
                  close();
                  router.refresh();
                }}
              />
            )}
            {mode === "add" && rows.length > 0 && (
              <div className="rounded-lg border border-border">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-2 text-base">
                  <span className="flex items-center gap-1.5 text-brand">
                    <CheckCircleIcon className="size-4" weight="fill" /> {t("{n} rânduri valide", { n: valid.length })}
                  </span>
                  {invalid > 0 && (
                    <span className="flex items-center gap-1.5 text-destructive">
                      <WarningCircleIcon className="size-4" weight="fill" /> {t("{n} cu probleme (vor fi sărite)", { n: invalid })}
                    </span>
                  )}
                  {duplicates.length - inFile > 0 && (
                    <span className="flex items-center gap-1.5 text-[oklch(0.5_0.13_65)]">
                      <CopyIcon className="size-4" weight="fill" /> {t("{n} deja în registru", { n: duplicates.length - inFile })}
                    </span>
                  )}
                  {inFile > 0 && (
                    <span className="flex items-center gap-1.5 text-[oklch(0.5_0.13_65)]">
                      <CopyIcon className="size-4" weight="fill" /> {t("{n} rânduri se repetă în fișier", { n: inFile })}
                    </span>
                  )}
                  <span className="ml-auto tabular text-muted-foreground">
                    {egalitarian
                      ? t("{n} pe tabel · {m} minori", { n: valid.length - minorsCount, m: minorsCount })
                      : t("Total: {value} {unit}", { value: formatShare(totalUnits, 2, locale), unit })}
                  </span>
                </div>
                <div className="max-h-56 overflow-auto">
                  <table className="w-full text-base">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr className="border-b border-border">
                        <th className="w-10 px-3 py-1.5 text-right font-medium">{t("Nr.")}</th>
                        <th className="px-3 py-1.5 font-medium">{t("Nume")}</th>
                        <th className="px-3 py-1.5 font-medium">{t("Localitate")}</th>
                        {egalitarian ? (
                          <>
                            <th className="px-3 py-1.5 text-right font-medium">{t("Data nașterii")}</th>
                            <th className="px-3 py-1.5 font-medium" />
                          </>
                        ) : (
                          <>
                            <th className="px-3 py-1.5 text-right font-medium">{t("Cotă")}</th>
                            <th className="px-3 py-1.5 font-medium">{t("Stare")}</th>
                          </>
                        )}
                        <th className="px-3 py-1.5 font-medium">{t("Telefon")}</th>
                        <th className="px-3 py-1.5 font-medium">{t("Probleme")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 200).map((r) => (
                        <tr key={r.index} className="border-b border-border last:border-0">
                          <td className="px-3 py-1.5 text-right tabular text-muted-foreground">{r.registryNo ?? "—"}</td>
                          <td className="px-3 py-1.5 font-medium">{r.fullName || <span className="text-muted-foreground">—</span>}</td>
                          <td className="px-3 py-1.5 text-muted-foreground">{r.locality ?? ""}</td>
                          {egalitarian ? (
                            <EgalCells birthDate={r.birthDate} error={r.errors.length ? r.errors[0] : undefined} today={today} />
                          ) : (
                            <>
                              <td className="px-3 py-1.5 text-right tabular">{r.shares}</td>
                              <td className="px-3 py-1.5 text-muted-foreground">{r.status ? t(statusLabel[r.status]) : r.errors.length ? "—" : t("Activ")}</td>
                            </>
                          )}
                          <td className="px-3 py-1.5 text-muted-foreground tabular">{r.phone ?? ""}</td>
                          <td className="w-56 px-3 py-1.5 text-xs">
                            {r.errors.length > 0 ? (
                              <span className="text-destructive">{r.errors.map((e) => t(e)).join(" · ")}</span>
                            ) : r.duplicateOf ? (
                              <span className="text-[oklch(0.5_0.13_65)]">
                                {r.duplicateOf.identical
                                  ? t("identic cu nr. {n} din registru", { n: r.duplicateOf.registryNo })
                                  : t("pare a fi nr. {n} din registru", { n: r.duplicateOf.registryNo })}
                              </span>
                            ) : r.repeatOfRow ? (
                              <span className="text-[oklch(0.5_0.13_65)]">{t("repetă rândul {n} din fișier", { n: r.repeatOfRow })}</span>
                            ) : r.warnings.length > 0 ? (
                              <span className="text-muted-foreground">{r.warnings.map((w) => t(w)).join(" · ")}</span>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {mode === "add" && rows.some((r) => r.errors.includes("Nr. registru există deja în obște")) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-secondary px-4 py-2.5 text-base">
                <p className="min-w-0 flex-1">
                  {t(
                    "Unele numere din tabel sunt deja folosite în registru. Dacă numerele din fișier nu sunt numerele din registru, alegeți „— nu se importă —” la coloana cu numărul: Răzeș dă atunci numere noi, în continuare.",
                  )}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => setFields((f) => f.map((x) => (x === "registryNo" ? "ignore" : x)))}>
                  {t("Dați numere noi, în continuare")}
                </Button>
              </div>
            )}
            {mode === "add" && duplicates.length > 0 && (
              <fieldset className="space-y-2 rounded-lg border border-[oklch(0.8_0.09_75)] bg-warning-soft/50 px-4 py-3">
                <legend className="px-1 font-medium">
                  {inFile === duplicates.length
                    ? t("{n} rânduri se repetă în fișier", { n: duplicates.length })
                    : t("{n} rânduri repetă membri care sunt deja în registru", { n: duplicates.length })}
                </legend>
                <p className="text-base text-muted-foreground">
                  {inFile < duplicates.length &&
                    t(
                      "Au același nume și aceeași localitate ca un membru înscris, iar datele lor nu arată că ar fi persoane diferite. Dacă le înscrieți, aceeași persoană apare de două ori și cotele ei se numără de două ori.",
                    )}
                  {identicalDuplicates > 0 && ` ${t("{m} dintre ele sunt identice în toate coloanele.", { m: identicalDuplicates })}`}
                  {inFile > 0 &&
                    ` ${t("{m} rânduri sunt identice cu un rând de mai sus din același fișier (aceeași persoană scrisă de două ori).", { m: inFile })}`}
                </p>
                <label className="flex items-start gap-2 text-base">
                  <input
                    type="radio"
                    name="dups"
                    className="mt-1 size-4 accent-[var(--brand)]"
                    checked={!withDuplicates}
                    onChange={() => setWithDuplicates(false)}
                  />
                  <span>{t("Nu le înscrie; înscrie doar membrii noi (recomandat)")}</span>
                </label>
                <label className="flex items-start gap-2 text-base">
                  <input
                    type="radio"
                    name="dups"
                    className="mt-1 size-4 accent-[var(--brand)]"
                    checked={withDuplicates}
                    onChange={() => setWithDuplicates(true)}
                  />
                  <span>{t("Înscrie-le oricum: sunt persoane diferite, cu același nume")}</span>
                </label>
              </fieldset>
            )}
            {mode === "add" && (
              <>
                <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="docNumber">{t("Nr. anexei / actului (opțional)")}</Label>
                    <Input id="docNumber" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder={t("ex. Anexa 39, nr. 1187")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="docDate">{t("Data actului (opțional)")}</Label>
                    <Input id="docDate" type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={close}>
                    {t("Renunță")}
                  </Button>
                  <Button onClick={doImport} disabled={pending || valid.length === 0}>
                    {pending
                      ? t("Se înscriu…")
                      : valid.length
                        ? plural(locale, valid.length, "Înscrie 1 membru", "Înscrie {n} membri", "Înscrie {n} de membri")
                        : t("Înscrie membri")}
                  </Button>
                </DialogFooter>
              </>
            )}
          </TabsContent>
          <TabsContent value="one" className="mt-4">
            <form onSubmit={addOne} className="space-y-3">
              <div className="grid grid-cols-2 gap-3 mobile:grid-cols-1">
                <Field label={t("Nume și prenume")} id="fn" required value={one.fullName} onChange={(v) => setOne({ ...one, fullName: v })} />
                {egalitarian ? (
                  <Field
                    label={t("Data nașterii")}
                    id="bd"
                    type="date"
                    value={one.birthDate}
                    onChange={(v) => setOne({ ...one, birthDate: v })}
                    hint={t("Sub 18 ani: apare ca minor și intră pe tabel la majorat.")}
                  />
                ) : (
                  <Field
                    label={t("Cotă ({unit})", { unit })}
                    id="sh"
                    required
                    value={one.shares}
                    onChange={(v) => setOne({ ...one, shares: v })}
                    placeholder={t("ex. 2,5")}
                    hint={t("Procentul din obște îl calculează Răzeș din cotă.")}
                  />
                )}
                {!egalitarian && (
                  <div className="space-y-1.5">
                    <Label htmlFor="st">{t("Stare")}</Label>
                    <select id="st" className={select} value={one.status} onChange={(e) => setOne({ ...one, status: e.target.value })}>
                      {(["active", "deceased", "succession", "suspended"] as const).map((s) => (
                        <option key={s} value={s}>
                          {t(statusLabel[s])}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-muted-foreground">{t("Decedații și cei cu succesiunea în curs nu primesc lemne și nu votează.")}</p>
                  </div>
                )}
                <LocalityPicker label={t("Localitate")} id="loc" value={one.locality} onChange={(v) => setOne({ ...one, locality: v })} />
                <Field label={t("Telefon")} id="ph" value={one.phone} onChange={(v) => setOne({ ...one, phone: v })} />
                <Field label={t("Email")} id="em" type="email" value={one.email} onChange={(v) => setOne({ ...one, email: v })} />
              </div>
              <Field label={t("Adresă")} id="ad" value={one.address} onChange={(v) => setOne({ ...one, address: v })} />
              {egalitarian && (
                <p className="text-base text-muted-foreground">
                  {t(
                    "În obștile egalitare fiecare membru are un drept egal: nu există cotă sau procent de completat, iar starea (pe tabel sau minor) rezultă din data nașterii.",
                  )}
                </p>
              )}
              <DialogFooter className="pt-2">
                <Button variant="ghost" type="button" onClick={close}>
                  {t("Renunță")}
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? t("Se înscrie…") : t("Înscrie membrul")}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/** "Actualizez membrii existenți": what will change for each member found by number, then one button to apply it. */
function UpdatePreview({
  rows,
  members,
  egalitarian,
  overwrite,
  setOverwrite,
  onDone,
}: {
  rows: ReturnType<typeof buildRows>;
  members: Member[];
  egalitarian: boolean;
  overwrite: boolean;
  setOverwrite: (v: boolean) => void;
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [pending, start] = useTransition();
  const usable = rows.filter((r) => r.errors.length === 0);
  const sheet = usable.map((r) => ({
    registryNo: r.registryNo,
    fullName: r.fullName || null,
    locality: r.locality,
    address: r.address,
    phone: r.phone,
    email: r.email,
    birthDate: r.birthDate,
    status: r.status,
  }));
  const plans = planUpdates(sheet, members, { overwrite, egalitarian });
  const changing = plans.filter((p) => p.member && p.changes.length);
  const missing = plans.filter((p) => !p.member).length;
  const kept = plans.reduce((a, p) => a + p.kept.filter((c) => !overwrite || c.note).length, 0);
  const show = (field: string, v: string | null) =>
    !v ? "—" : field === "status" ? t(statusLabel[v] ?? v) : field === "birthDate" ? (parseBirthDate(v) ? fmtDate(parseBirthDate(v) as string, locale) : v) : v;

  function apply() {
    start(async () => {
      const r = await updateMembersFromSheetAction({ overwrite, rows: sheet });
      if (!r.ok) return void showError(r.error);
      toast.success(
        plural(locale, r.data.updated, "Am actualizat datele unui membru.", "Am actualizat datele a {n} membri.", "Am actualizat datele a {n} de membri."),
      );
      onDone();
    });
  }

  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-secondary px-4 py-2.5 text-base">
        {egalitarian
          ? t(
              "Fiecare rând își găsește membrul după Nr. de pe tabel. Se completează numele, localitatea, adresa, telefonul, emailul și data nașterii; o celulă goală nu șterge nimic. Cine e pe tabel nu se schimbă de aici: intrarea și ieșirea se înregistrează cu actul lor.",
            )
          : t(
              "Fiecare rând își găsește membrul după Nr. din registru. Se completează numele, localitatea, adresa, telefonul, emailul, data nașterii și starea; o celulă goală nu șterge nimic. Cotele nu se schimbă de aici: o schimbare de cotă se înregistrează cu actul ei (moștenire, transfer sau corecție).",
            )}
      </p>
      <label className="flex items-start gap-2 text-base">
        <input type="checkbox" className="mt-1 size-4 accent-[var(--brand)]" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
        <span>{t("Înlocuiește și datele care există deja (altfel se completează doar câmpurile goale)")}</span>
      </label>
      <div className="rounded-lg border border-border">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-2 text-base">
          <span className="flex items-center gap-1.5 text-brand">
            <CheckCircleIcon className="size-4" weight="fill" /> {t("{n} membri de actualizat", { n: changing.length })}
          </span>
          {missing > 0 && <span className="text-destructive">{t("{n} numere care nu există în registru", { n: missing })}</span>}
          {rows.length - usable.length > 0 && (
            <span className="text-destructive">{t("{n} cu probleme (vor fi sărite)", { n: rows.length - usable.length })}</span>
          )}
          {kept > 0 && <span className="text-muted-foreground">{t("{n} valori diferite păstrate", { n: kept })}</span>}
        </div>
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-base">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="w-12 px-3 py-1.5 text-right font-medium">{t("Nr.")}</th>
                <th className="px-3 py-1.5 font-medium">{t("Nume")}</th>
                <th className="px-3 py-1.5 font-medium">{t("Ce se schimbă")}</th>
              </tr>
            </thead>
            <tbody>
              {plans
                .filter((p) => !p.member || p.changes.length || p.kept.some((c) => !overwrite || c.note))
                .slice(0, 200)
                .map((p, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a sheet row may repeat a number; the position identifies it
                  <tr key={i} className="border-b border-border align-top last:border-0">
                    <td className="px-3 py-1.5 text-right tabular text-muted-foreground">{p.registryNo ?? "—"}</td>
                    <td className="px-3 py-1.5 font-medium">{p.member?.fullName ?? "—"}</td>
                    <td className="px-3 py-1.5 text-xs">
                      {p.error && <span className="text-destructive">{t(p.error)}</span>}
                      {p.changes.map((c) => (
                        <div key={c.field}>
                          <span className="text-muted-foreground">{t(UPDATE_FIELD_LABEL[c.field])}:</span> {show(c.field, c.from)} →{" "}
                          <strong>{show(c.field, c.to)}</strong>
                        </div>
                      ))}
                      {p.kept
                        .filter((c) => !overwrite || c.note)
                        .map((c) => (
                          <div key={`k-${c.field}`} className="text-muted-foreground">
                            {t(UPDATE_FIELD_LABEL[c.field])}:{" "}
                            {t("rămâne {value} (în fișier: {other})", { value: show(c.field, c.from), other: show(c.field, c.to) })}
                            {c.note && <span className="text-[oklch(0.5_0.13_65)]"> · {t(c.note)}</span>}
                          </div>
                        ))}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      <DialogFooter>
        <Button onClick={apply} disabled={pending || changing.length === 0}>
          {pending ? t("Se actualizează…") : t("Actualizează {n} membri", { n: changing.length || "" })}
        </Button>
      </DialogFooter>
    </div>
  );
}

/** Preview cells for an egalitarian row: birth date plus whether the person is already on the table. */
function EgalCells({ birthDate, error, today }: { birthDate: string | null; error?: string; today: string }) {
  const t = useT();
  const locale = useLocale();
  const iso = parseBirthDate(birthDate);
  return (
    <>
      <td className="px-3 py-1.5 text-right whitespace-nowrap tabular">{iso ? fmtDate(iso, locale) : (birthDate ?? "—")}</td>
      <td className="w-48 px-3 py-1.5 text-xs">
        {error ? (
          <span className="text-destructive">{t(error)}</span>
        ) : isAdultOn(iso, today) ? (
          <span className="text-muted-foreground">{t("pe tabel")}</span>
        ) : (
          <span className="text-[oklch(0.45_0.1_250)]">{t("minor, intră la 18 ani")}</span>
        )}
      </td>
    </>
  );
}

export function Field({
  label,
  id,
  value,
  onChange,
  required,
  placeholder,
  type = "text",
  hint,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  placeholder?: string;
  type?: string;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} required={required} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
