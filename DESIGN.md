# DESIGN.md — TacticX (Parimatch Match Intelligence)

## 1. Visual Philosophy & North Star
TacticX is a **high-contrast, dark-first sports & betting intelligence terminal** styled in **Parimatch**'s signature obsidian-and-electric-yellow aesthetic.

- **Clarity over decoration:** Every surface, border, and color carries semantic meaning (live status, model confidence, market edge, or data provenance).
- **High-voltage contrast:** Pitch-black/obsidian canvases (`#0B0B0D`) and dark charcoal cards (`#141417`) let **Electric Yellow (`#FEE100`)** primary CTAs, active tabs, and key edges pop immediately.
- **Readable button contrast:** Solid `#FEE100` buttons, pills, and badges **must always use dark obsidian text (`#0B0B0D` / `text-surface-base`)**, never white text.

---

## 2. Color System & Semantic Tokens

Use the Tailwind theme tokens defined in `frontend/tailwind.config.js` rather than raw hex values or ad-hoc `slate-*` / `emerald-*` utilities.

### Surfaces & Borders
| Role | Token / Class | Hex | Usage |
|---|---|---|---|
| **Canvas Base** | `bg-surface-base` / `bg-parimatch-bg` | `#0B0B0D` | Page background, sticky header backdrop |
| **Primary Card** | `bg-surface-card` / `bg-parimatch-card` | `#141417` | Match groups, intelligence cards, filter bars |
| **Elevated / Nested** | `bg-surface-cardMuted` / `bg-parimatch-cardLight` | `#1D1D22` | Active tabs, hover rows, secondary chips, inputs |
| **Subtle Border** | `border-surface-border` / `border-parimatch-border` | `#2A2A32` | Card outlines, section dividers, table rules |
| **Hover Border** | `border-surface-borderLight` | `#3A3A45` | Interactive card/button hover states |

### Brand & Semantic Accents
| Role | Token / Class | Hex | Usage |
|---|---|---|---|
| **Primary Accent** | `text-parimatch-yellow` / `bg-brand-500` | `#FEE100` | Active nav/tabs, primary CTA, key edge, healthy status |
| **Accent Hover** | `bg-parimatch-yellowHover` | `#e5c900` | Primary button hover |
| **Live / Danger** | `text-parimatch-red` | `#ff4b4b` | Live in-play status, negative delta, errors |
| **Win / Positive** | `text-parimatch-win` | `#22c55e` | Explicit W/L form wins and verified hit outcomes |
| **Warning / AI** | `text-parimatch-amber` | `#f59e0b` | Degraded status, qualitative AI / MiroFish highlights |
| **Info / Neutral** | `text-parimatch-blue` | `#3b82f6` | Informational badges, neutral comparison metrics |
| **Muted Text** | `text-parimatch-textMuted` | `#9ca3af` | Secondary labels, timestamps, metadata |

---

## 3. Typography & Numeric Alignment

Defined in `frontend/src/index.css` and `frontend/tailwind.config.js`:

- **Display & UI Sans:** `Plus Jakarta Sans` (`font-sans`)
  - Page titles (`h1`): `text-2xl font-extrabold tracking-tight text-white`
  - Section headers (`h2`/`h3`): `text-sm` to `text-base font-bold text-white`
  - Body / labels: `text-xs` to `text-sm text-zinc-100` / `text-parimatch-textMuted`
- **Data, Odds & Telemetry:** `Roboto Mono` (`font-mono`)
  - `tabular-nums` is enforced globally on `.font-mono` in `index.css` so scores, kickoff times, probabilities, xG values, odds, and KPI counters align vertically without jitter during live polling.

---

## 4. Layout, Spacing & Component Grammar

- **Container:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`
- **Vertical Rhythm:** `py-6 space-y-6` (detail pages) or `space-y-8` (dashboard)
- **Border Radius:**
  - Primary cards & panels: `rounded-2xl`
  - Inputs, buttons, nav items: `rounded-lg` or `rounded-xl`
  - Status pills / count badges: `rounded-md` or `rounded-full`
- **Interactive States:**
  - Keep transitions crisp (`transition-colors` / `transition-all duration-150`).
  - Use subtle border shifts (`hover:border-surface-borderLight` or `hover:border-parimatch-yellow/50`) instead of heavy drop shadows or scale-up jumps.

---

## 5. Motion & Animation Rules

- **Functional motion only:** Use CSS/Tailwind transitions for tabs, drawers, modals, and live-data updates.
- **No competing perpetual animations:** At most one subtle live indicator (`animate-ping` on the **Live In-Play** dot only when `liveCount > 0`).
