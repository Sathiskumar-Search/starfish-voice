# Design system

Figma file: **StarFish AI OS - Premium UI** (https://www.figma.com/design/bSAmhn2KgoICAMrEobjLZK)

Contents: colour and dimension variables, Geist text styles, shadows, 18 icon components (lucide), Badge (7 tones), Button (4 variants), NavItem, KPI Card, Branch Row, Approval Row, and the full **CEO Command Centre** screen (1440 wide).

## Tokens in code

`frontend/src/app/globals.css` mirrors the Figma variables in a Tailwind 4 `@theme` block:

| Figma variable | Tailwind token |
|---|---|
| bg/canvas, bg/surface, bg/subtle, bg/hover | `canvas`, `surface`, `subtle`, `hover` |
| bg/sidebar, sidebar-hover, sidebar-active | `sidebar`, `sidebar-hover`, `sidebar-active` |
| border/default, border/strong | `line`, `line-strong` |
| text/primary, secondary, muted | `ink`, `ink-2`, `ink-3` |
| brand/yellow (#FCC800), yellow-soft, yellow-ink | `brand`, `brand-soft`, `brand-ink` |
| status success, danger, info, warning, ai (+ soft) | `success`, `danger`, `info`, `warning`, `ai` (+ `-soft`) |
| radius sm/md/lg | `rounded-sm` 8, `rounded-md` 10, `rounded-lg` 14 |
| Shadow/Card, Shadow/Overlay | `shadow-card`, `shadow-overlay` |
| Overline text style | `eyebrow` utility |

Typeface: Geist and Geist Mono (`geist` package, self-hosted).

## Principles

- Calm, dense, enterprise: neutral canvas, one brand accent, status colour only where it carries meaning.
- AI content is visually distinct (dark briefing card, violet AI tone) and always shows its source.
- Demo data is always labelled.
