# DESIGN — Răzeș

## 1. References (what is borrowed)
- **Linear (issues list):** rows with 0.625rem vertical padding, quiet sidebar with ≤7 items, keyboard-first, ⌘K everywhere.
- **Stripe Dashboard (payments / balance ledger):** money-like tables with tabular numbers, right-aligned amounts, a detail page that is a header + key/value column + history timeline.
- **Attio (record page):** person record = big name, properties column on the left, activity feed on the right.

## 2. Palette (OKLCH) — olive-tinted neutrals + one spruce accent (< 10 % of pixels)
| Role | Value |
|---|---|
| canvas | `oklch(0.995 0.002 120)` |
| surface / sidebar | `oklch(0.975 0.005 120)` |
| border | `oklch(0.915 0.007 120)` |
| text | `oklch(0.23 0.014 145)` |
| muted text | `oklch(0.44 0.014 140)` (≥ 4.5:1 on canvas) |
| accent (spruce) | `oklch(0.47 0.09 158)` / soft `oklch(0.955 0.025 158)` |
| tape (memorable element) | wood `oklch(0.925 0.045 85)`, ticks `oklch(0.55 0.05 70)` |
| warning | `oklch(0.46 0.1 65)` · danger `oklch(0.49 0.17 27)` · success = accent |

## 3. Type
Bricolage Grotesque Variable (display, 600–700, tracking −0.02em) + Hanken Grotesk Variable (UI 400/500/600, body, controls and tables 1rem with 1.5 leading, metadata 0.9375rem). Both ship latin-ext (ș ț ă â î). Numbers always `tabular-nums`. No mono (not a dev tool) except registry codes.

## 4. Layout concept
A quiet ledger: left sidebar for the obște, wide tables that read like a land register, detail pages with a properties column and a history timeline of documented changes.

## 5. Memorable element — the stânjen tape
Shares and quorum are drawn as a wooden measuring tape (stânjenul was the old measure of forest rights): a wood-tone bar with fine tick marks every 1 %, numbered ticks every 10 %, the filled part in spruce, and the quorum threshold as a notch. Used on: member page (share of the commons), assembly check-in (quorum filling live), distribution (allocated vs total). Exactly this one flourish.

## 6. Forbidden for this product
Everything in 05 §4, plus: forest photos or tree illustrations, leaf icons, green gradients, folk-ornament (motive populare) borders, parchment/cream backgrounds, serif "heritage" headlines, rounded-2xl cards with shadows, emoji. The domain shows up only through the tape and the vocabulary.

## 7. Reading and action hierarchy

- Keep the fluid root and 1 / 1.125 / 1.25 preferences. The former 13px table face was too small for the names and figures people verify most often. Both `text-sm` (library controls) and `text-base` now resolve to 1rem. Reserve `text-xs` for supporting details. Use `text-section` (1.25rem) and `text-page` (2rem) inside the app.
- Use the 0.25rem grid. Leave 0.5rem inside control groups, 1rem between related fields, 1.5–2rem between sections. Corners are 0.5rem. Prefer a single rule or an olive band over a box inside a box.
- One spruce primary action per task. Outline for alternatives and ghost for utilities. Use darker warning and danger ink for legibility. An input border is `oklch(0.635 0.015 140)` so empty fields stand out from quiet dividers. Keep keyboard focus solid and offset.
- Let sections respond to the width left after navigation and text scaling. Allow long names, labels and descriptions to wrap. A real data grid can scroll inside its own container. Preserve the A4 page settings and fixed document type separately.

## 8. Phones and tablets (< 1024 px)

- A separate, compact layout. Every phone rule sits behind the `mobile:` variant (`@media (width < 1024px)`), and phone-only elements carry `desk:hidden`. Nothing at 1024 px and wider may change because of it; check with the desktop screenshots before shipping.
- Shell: a slim top bar (commons name, search) and a bottom tab bar within thumb reach: Panou, Membri, Adunări, Împărțiri, Mai mult. "Mai mult" is a bottom sheet with the other pages, the commons switcher, language and text size, and sign-out. The desktop sidebar and top bar are hidden.
- Base size 16 px (iOS does not zoom into focused fields), tap targets at least 44 px, safe-area insets respected.
- Wide tables become lists of tappable rows (members, ledger, check-in, votes, deliveries); the desktop table stays as it is next to it. Data grids that only make sense wide (imports, reports) may scroll inside their own box.
- Dialogs open as bottom sheets; forms go to one column; filter chips scroll sideways on one line; keyboard hints are hidden.
- Print documents keep their A4 layout and are zoomed to the screen width (`FitDocumentsToScreen`), never reflowed.
- First visit to the app on a phone: a one-time note that the full experience is on a computer, with "Continuă pe telefon".
