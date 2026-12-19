# Backup și restaurare

## Copiile automate

O dată pe zi, Răzeș scrie o copie completă a datelor (toate obștile, membrii, adunările, împărțirile, documentele, conturile) într-un fișier `razes-backup-AAAA-LL-ZZ-OO-MM.jsonl.gz`:

| Instalare | Folder |
|---|---|
| Windows | `Documente\Răzeș\Backup` |
| Docker (compose) | volumul `razes-backups` |
| Altfel | `RAZES_BACKUP_DIR`, implicit `<RAZES_DATA_DIR>/backups` |

Se păstrează ultimele 14 (`RAZES_BACKUP_KEEP`). Din **Contul meu → Instalare** vedeți ultima copie și puteți face una imediat.

**Copiați periodic folderul pe un stick sau într-un cloud.** O copie ținută doar pe același calculator se pierde odată cu el.

Fișierul conține date personale ale membrilor obștii: păstrați-l în siguranță.

## Restaurare

Restaurarea se face într-o bază de date **nouă** (goală):

1. Opriți Răzeș (Windows: meniul Start → Răzeș → Oprește Răzeș).
2. Mutați deoparte folderul de date (Windows: redenumiți `%LOCALAPPDATA%\Razes\data` în `data-vechi`).
3. Rulați restaurarea:
   - din codul sursă: `pnpm restore-backup "cale/către/razes-backup-....jsonl.gz"`
   - pe Windows, în `%LOCALAPPDATA%\Programs\Razes\app`, cu `RAZES_DATA_DIR` setat:
     ```powershell
     $env:RAZES_DATA_DIR = "$env:LOCALAPPDATA\Razes\data"
     ..\node\node.exe scripts\restore-backup.mjs "C:\Users\...\Documente\Răzeș\Backup\razes-backup-....jsonl.gz"
     ```
   Comanda creează tabelele și încarcă datele; refuză o bază care are deja conturi.
4. Porniți Răzeș. Totul este ca la momentul copiei.

## Mutarea pe alt calculator

Instalați Răzeș pe calculatorul nou și urmați pașii de restaurare cu ultima copie de pe cel vechi. Sau, cu Răzeș oprit pe ambele, copiați direct folderul `%LOCALAPPDATA%\Razes\data`.

## Parolă uitată

- Cu un **cod de recuperare** (primite la configurare sau din Contul meu): pagina „Ați uitat parola?”.
- Un coleg: proprietarul sau un administrator al obștii îi dă o **parolă temporară** din Setări → Echipă.
- Oricine, de pe server (cu Răzeș oprit, dacă folosește baza inclusă):
  ```bash
  pnpm reset-password adresa@exemplu.ro
  # pe Windows, în %LOCALAPPDATA%\Programs\Razes\app, cu RAZES_DATA_DIR setat ca mai sus:
  #   ..\node\node.exe scripts\reset-password.mjs adresa@exemplu.ro
  ```
