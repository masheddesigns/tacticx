# TacticX Design System (`MASTER.md`)

> **Architecture:** Squawka Data-Dense Layout + TacticX Lime `#C2FF38` Accent (from brand logo) + `ui-ux-pro-max` (`Density: 8/10`)
> **Single Source of Truth:** All pages and components should consume tokens from `frontend/tailwind.config.js` & `frontend/src/index.css`, and UI primitives from `frontend/src/components/ui/DesignSystem.tsx`.

---

## 1. Color Tokens

### Brand & Semantic Accents
| Role | Dark Mode | Light Mode | Token / Class |
|------|-----------|------------|---------------|
| **Primary Brand Accent** | `#C2FF38` (TacticX Lime) | `#C2FF38` pill / `#3F6212` text & border | `brand-500`, `text-[#C2FF38]`, `bg-[#C2FF38]` |
| **Text on `#C2FF38` Pill** | `#0B101C` (logo navy) | `#0B101C` (logo navy) | `text-[#0B101C]` |
| **Hover Accent** | `#A8E62E` | `#2F4C0E` | `brand-600` |
| **Header Chrome (Row 1)** | `#0B101C` | `#0B101C` (always dark chrome) | `.sq-navbar-row1` |
| **Live / Alert Accent** | `#E81E25` | `#BE123C` / `#E81E25` | `parimatch-red`, `rose-500` |
| **Win / Positive** | `#16A34A` / `#34D399` | `#047857` | `emerald-500` |

### Surface Hierarchy
| Surface | Dark Mode (`html.dark`) | Light Mode (`html.light`) | Token |
|---------|-------------------------|---------------------------|-------|
| **Page Canvas** | `#0B101C` (logo navy) | `#F2F4F7` | `bg-surface-base` (`--tx-bg`) |
| **Card Surface** | `#15181E` | `#FFFFFF` | `bg-surface-card` (`--tx-surface`) |
| **Elevated / Table Header** | `#1E222B` | `#EEF1F5` | `bg-surface-cardMuted` (`--tx-elevated`) |
| **Hairline Border** | `#2A303C` | `#DCE1E8` | `border-surface-border` (`--tx-border`) |
| **Primary Ink** | `#F4F4EC` (logo cream) | `#0B101C` | `text-slate-900 dark:text-slate-100` |
| **Muted Ink (>=4.5:1)** | `#94A3B8` | `#525C6A` | `text-slate-600 dark:text-slate-400` |

---

## 2. Typography (`Archivo` + `Roboto Mono`)

Loaded in `frontend/index.html`:
- **Display & Body:** `Archivo:wdth,wght@75..100,300..800`
- **Tabular Numbers / Odds / Timestamps:** `Roboto Mono` (`font-mono`, `tabular-nums`)

| Element | Rule |
|---------|------|
| `h1` | `Archivo`, `font-weight: 800`, `letter-spacing: -0.04em`, `wdth 100` |
| `h2` / Section Titles | `Archivo`, `font-weight: 800`, `letter-spacing: -0.02em`, `uppercase` |
| `.sq-tab-text` | `font-weight: 600`, `letter-spacing: -0.02em`, `uppercase`, `wdth 80` |
| `.sq-table-text` | `14px`, `line-height: 1.2`, `wdth 87.5` |

---

## 3. Components & Data Tables

- **Cards (`TxCard`):** `rounded-lg`, `border-surface-border`, `shadow-sm`. Featured `accent` cards use `border-t-2 border-t-brand-500`.
- **Tabs (`TxTabBar`):** Active tab uses `bg-[#C2FF38] text-[#0B101C] border-[#C2FF38] font-bold` + `.sq-tab-text`. On mobile (`< 640px`), minimum `40px` tap height (`min-h-[40px]`).
- **Tables (`<table>`):**
  - Wrap every table in `overflow-x-auto` so `375px` mobile never overflows horizontally.
  - `thead th` uses `--tx-elevated`, `11px` uppercase semi-condensed `Archivo`, `--tx-muted`, and `--tx-border`.
  - `tbody tr` uses subtle hover (`--tx-elevated / 0.55`) and hairline dividers.

---

## 4. Accessibility & Pre-Delivery Checklist

- **Keyboard Focus:** Global `focus-visible` `2px solid rgb(var(--tx-accent))` outline with `2px` offset.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` disables non-essential animations.
- **Touch Targets:** Mobile interactive controls `>= 40px` (`min-h-[40px] sm:min-h-0`).
- **Live Regions:** Async status/toast banners use `role="status"` and `aria-live="polite"`.
- **No Unhandled Broken Logos:** `TeamLogo` caches failed URLs and renders monogram fallbacks.
- **Breakpoints Verified:** `375px` (mobile), `768px` (tablet), `1280px` (desktop), `1440px` (wide).
