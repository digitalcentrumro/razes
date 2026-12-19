# Răzeș

**Registrul obștii, la zi și fără certuri.** Răzeș este o aplicație gratuită și open source pentru obștile de moșneni și răzeși, composesorate și asociații urbariale: registrul membrilor cu cote și moșteniri, adunările generale cu cvorum și vot, împărțirea lemnelor și a dividendelor și toate documentele care se semnează. În română și în maghiară.

🇬🇧 [Read in English](README.md) · 🌐 [razes.ro](https://razes.ro) · ▶️ [Demo (doar de citit)](https://demo.razes.ro)

![Adunarea generală în Răzeș: ruleta cvorumului și voturile pe fiecare punct](docs/screenshots/assembly.png)

## Datele rămân la obște

Răzeș rulează pe calculatorul sau serverul obștii. Nimeni din afară, nici dezvoltatorii Răzeș, nu vede datele. Aplicația nu trimite emailuri și nu are nevoie de cont nicăieri.

## Ce face

- **Registrul membrilor și al cotelor**: importul anexei validate direct din Excel; fiecare cotă în unitatea din statut (stânjeni, ha, drepturi…) și ca procent; nicio pierdere la rotunjire.
- **Moșteniri, transferuri, corecții** cu actul fiecăreia. Nimic nu se șterge; o greșeală se anulează la vedere.
- **Obști egalitare** (devălmașe): un drept egal pe membru, data nașterii, actualizarea anuală (cine împlinește 18 ani, decesele) și tabelul anual pentru judecătorie.
- **Adunarea generală**: lista de prezență înghețată la convocare, prezența pe nume, ruleta cvorumului, voturile pe fiecare punct (pe cote sau un membru – un vot), convocator, proces-verbal, scrisori și etichete, termenul de contestare de 15 zile.
- **Conducerea și hotărârile**: mandatele consiliului și urmărirea hotărârilor adoptate.
- **Împărțiri**: lemne de foc sau dividende, pe cote sau egal, cu plafon, impozit reținut, predare bifată și tabel de semnături.
- **Arhiva de documente**, **rapoarte**, **export complet** (Excel, JSON și documentele), **jurnal**.
- **Echipa**: consiliul modifică, cenzorul și contabilul citesc; invitațiile sunt linkuri pe care le trimiteți voi.

## Instalare

| Unde | Cum |
|---|---|
| **Un calculator cu Windows** | `Razes-Setup-<versiune>.exe` din [Releases](https://github.com/digitalcentrumro/razes/releases), apoi iconița **Răzeș** de pe Desktop. [Ghid](docs/deployment/windows.md) |
| **Un server, cu Docker** | `docker compose up -d`. [Ghid](docs/deployment/docker.md) |
| **Railway** | Din `Dockerfile`. [Ghid](docs/deployment/railway.md) |
| **Orice server Linux** | Node 24 și systemd. [Ghid](docs/deployment/vps.md) |

La prima pornire, Răzeș vă ghidează: contul administratorului, codurile de recuperare a parolei, unde se fac copiile de siguranță, apoi prima obște.

Copiile de siguranță și restaurarea: [docs/backup-si-restaurare.md](docs/backup-si-restaurare.md).

## Licență

[AGPL-3.0](LICENSE) © 2026 DIGITAL CENTRUM SRL. Puteți folosi, studia, modifica și distribui Răzeș gratuit. Dacă oferiți altora, prin rețea, o versiune modificată, trebuie să publicați modificările sub aceeași licență.

Răzeș este un instrument de evidență. Nu ține loc de consultanță juridică, fiscală sau contabilă și nu înlocuiește actele oficiale.

Dezvoltat de **Digital Centrum S.R.L** · [www.digitalcentrum.ro](https://www.digitalcentrum.ro) · [contact@digitalcentrum.ro](mailto:contact@digitalcentrum.ro). Pentru instalare, adaptări sau alte proiecte, scrieți-ne.
