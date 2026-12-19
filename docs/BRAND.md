# Răzeș — kit de brand

Toate fișierele de mai jos se generează din aceeași sursă: `pnpm brand:export` (scriptul `scripts/brand-export.mjs`, folosește `satori` + `sharp`, ambele în devDependencies). Nu edita PNG-urile de mână: modifică scriptul și rulează-l din nou.

## 1. Semnul și logo-ul
**Semnul** e un stânjen (bara de măsurat a pădurilor) cu trei gradații. E singurul element grafic al mărcii; nu folosim copaci, frunze sau motive populare.

| Fișier | Folosire |
|---|---|
| `public/brand/razes-logo.svg` | logo principal (semn + „Răzeș”), pe fundal deschis |
| `public/brand/razes-logo-white.svg` | logo pe fundal închis (alb, gradațiile decupate) |
| `public/brand/razes-logo-1200.png`, `razes-logo-white-1200.png` | același logo în PNG, 1200 px lățime, fundal transparent |
| `public/brand/razes-mark.svg` | doar semnul, color |
| `public/brand/razes-mark-mono.svg` | semnul într-o singură culoare (cerneală) |
| `public/brand/razes-mark-white.svg` | semnul alb, pentru fundaluri închise |
| `public/brand/razes-mark-512.png`, `razes-mark-1024.png` | semnul în PNG (avatar, documente) |

Textul din logo e convertit în contururi, deci arată la fel peste tot (inclusiv „ă” și „ș”).

**Reguli**
- Spațiu liber în jurul logo-ului: cel puțin înălțimea literei „R”.
- Mărime minimă: logo 96 px lățime pe ecran (25 mm tipărit); semnul singur 16 px.
- Nu întinde, nu roti, nu schimba culorile, nu adăuga umbre sau degradeuri, nu pune logo-ul pe fotografii aglomerate.
- Pe fundal închis folosește doar varianta albă.

## 2. Culori
| Rol | HEX | OKLCH |
|---|---|---|
| Fundal (canvas) | `#fdfefc` | `oklch(0.995 0.002 120)` |
| Suprafață | `#f6f7f4` | `oklch(0.975 0.005 120)` |
| Text (cerneală) | `#191f19` | `oklch(0.23 0.014 145)` |
| Text secundar | `#4f554d` | `oklch(0.44 0.014 140)` |
| Molid (accent, sub 10 % din suprafață) | `#246a47` | `oklch(0.47 0.09 158)` |
| Molid deschis | `#e3f6ea` | `oklch(0.955 0.025 158)` |
| Text pe molid | `#f9fdfa` | `oklch(0.99 0.005 158)` |
| Lemn (bara de cvorum) | `#f4e5c5` | `oklch(0.925 0.045 85)` |
| Gradații lemn | `#856d52` | `oklch(0.55 0.05 70)` |

Sursa adevărului rămân variabilele din `src/app/globals.css`; valorile HEX sunt conversiile lor (și sunt în `src/lib/brand.ts`). Doar temă deschisă.

## 3. Tipografie
- **Titluri:** Bricolage Grotesque, 600–700, spațiere −0,02 em.
- **Text și interfață:** Hanken Grotesk, 400–500; cifrele în tabele cu `tabular-nums`.
- Amândouă au setul latin-ext (ă â î ș ț și ő ű pentru maghiară). În aplicație se încarcă din `@fontsource-variable/*`; imaginile sociale folosesc fișierele statice din `@fontsource/*` (formatul `.woff`, cerut de generatorul de imagini).

## 4. Iconițe
| Fișier | Unde apare |
|---|---|
| `src/app/favicon.ico` | 16, 32, 48 px — fila browserului, bookmark-uri |
| `src/app/icon.svg` | favicon scalabil (browsere moderne) |
| `src/app/apple-icon.png` | 180 × 180 — „Adaugă pe ecranul principal” pe iPhone/iPad |
| `public/icons/icon-192.png`, `icon-512.png`, `icon.svg` | aplicația instalată (PWA) |
| `public/icons/icon-maskable-512.png` | Android / Windows, cu zonă sigură de 20 % |
| `public/icons/icon-monochrome-512.png` | iconițe monocrome (ex. notificări) |

Iconița de aplicație = stânjenul alb pe pătrat molid. Manifestul aplicației (`src/app/manifest.ts`, servit la `/manifest.webmanifest`) pornește în `/app`, cu scurtături spre Membri, Adunări și Împărțiri. Aplicația se poate instala din Chrome/Edge (iconița de instalare din bara de adrese).

## 5. Aplicația și site-ul
- Aplicația nu se indexează: `robots.txt` blochează tot, iar `next.config.ts` trimite `X-Robots-Tag: noindex, nofollow` pe orice pagină.
- Imaginile pentru linkuri (Open Graph), metadatele pentru căutare și verificările după publicare țin de site-ul de prezentare razes.ro, care este un proiect separat.
