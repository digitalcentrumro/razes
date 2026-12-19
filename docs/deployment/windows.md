# Răzeș pe un calculator cu Windows

Pentru o obște care lucrează pe un singur calculator (sau pe câteva, în același birou). Nu trebuie instalat nimic altceva.

## Instalare

1. Descărcați `Razes-Setup-<versiune>.exe` din [Releases](https://github.com/digitalcentrumro/razes/releases).
2. Deschideți-l. Instalarea nu cere drepturi de administrator.
   - Windows poate afișa „Windows a protejat computerul” (programul nu are încă semnătură digitală): **Mai multe informații → Rulează oricum**.
3. La final, Răzeș se deschide singur. Prima dată vă ghidează prin configurare: contul administratorului, codurile de recuperare a parolei, apoi obștea.

## Ce pune instalatorul pe calculator

| Ce | Unde |
|---|---|
| Iconița **Răzeș** | pe Desktop și în meniul Start |
| Programul | `%LOCALAPPDATA%\Programs\Razes` |
| Datele (baza de date, cheia de sesiune, jurnalul) | `%LOCALAPPDATA%\Razes\data` |
| Copiile de siguranță zilnice | `Documente\Răzeș\Backup` |

Datele **nu** se șterg la dezinstalare și nici la actualizare.

## Cum se folosește

- **Dublu-clic pe iconiță**: pornește Răzeș în fundal (dacă nu rulează deja) și îl deschide într-o fereastră proprie (Microsoft Edge, fără bara de adrese).
- Închiderea ferestrei nu oprește Răzeș: data viitoare se deschide imediat. Pentru oprire: **meniul Start → Răzeș → Oprește Răzeș**.
- La instalare puteți bifa **Pornește Răzeș odată cu Windows**.

## Lucrul de pe mai multe calculatoare din birou

Pe calculatorul unde e instalat Răzeș: **meniul Start → Răzeș → Permite accesul din rețea**. Apare adresa (de exemplu `http://192.168.1.20:4600`) pe care colegii o deschid în browser, de pe calculatoarele lor. Dacă Windows întreabă, permiteți accesul pentru „Node.js” în **rețelele private**.

Calculatorul cu Răzeș trebuie să fie pornit cât timp lucrează colegii. Pentru a reveni: **Doar pe acest calculator**.

> Pe rețeaua locală conexiunea nu este criptată (http). Este potrivit pentru biroul obștii, nu pentru acces din internet; pentru asta folosiți un server cu https ([server propriu](vps.md), [Docker](docker.md)).

## Actualizare

Descărcați noul `Razes-Setup-<versiune>.exe` și rulați-l peste cel vechi. Răzeș se oprește, se actualizează, iar la pornire își actualizează singur baza de date. Din **Contul meu → Instalare** puteți verifica dacă există o versiune nouă.

## Copii de siguranță și mutarea pe alt calculator

Vedeți [Backup și restaurare](../backup-si-restaurare.md).

## Portul

Răzeș folosește portul **4600**. Dacă alt program îl ocupă, scrieți în `%LOCALAPPDATA%\Razes\config.txt` o linie `port=4601` (alt număr liber) și porniți din nou.

## Construirea instalatorului (pentru dezvoltatori)

```powershell
powershell -ExecutionPolicy Bypass -File packaging\windows\build.ps1
```

Are nevoie de Node 24, pnpm și [Inno Setup 6](https://jrsoftware.org/isinfo.php). Scriptul descarcă Node.js pentru Windows de pe nodejs.org (verificând SHA-256), compilează lansatorul (`packaging/windows/Launcher.cs`, cu compilatorul C# inclus în Windows) și face `dist\Razes-Setup-<versiune>.exe`.
