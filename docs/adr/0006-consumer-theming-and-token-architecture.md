# 0006. Consumer Theming and Semantic Token Architecture

Status: accepted

## Context

PickItWell's consumer-facing surfaces accumulated over 2,500 arbitrary Tailwind hex utilities (`93` unique hexes), 66 arbitrary `rgba(...)` shadows, 8 inline radial-gradient utilities, and over 1,500 `dark:` utility pairs across landing, auth, legal, and `/app/*` routes. Meanwhile, the original `--brand-*` CSS custom properties in `src/styles.css` were never exposed via `@theme inline`, `--destructive-foreground` had a light-mode contrast bug (matching `--destructive`), custom rules lived unlayered outside `@layer`, and `src/components/ui/sonner.tsx` read `useTheme()` from `next-themes` without a mounted `ThemeProvider` (defaulting to `"system"` and risking dark toasts over a light-only app).

## Decision

1. **Keep shadcn-managed theme definitions in `src/styles.css` with modular sub-files in `src/styles/`**:
   - `@custom-variant dark (&:is(.dark *));`, `:root`, `.dark`, and `@theme inline` remain directly in `src/styles.css` so `npx shadcn@latest add` continues to target the canonical file cleanly.
   - Base resets and custom utilities (`no-scrollbar`, `bg-hero-glow`) live in `src/styles/base.css`; custom scrollbars live in `src/styles/scrollbars.css` (using `@supports not (scrollbar-color: auto)` fallbacks and `color-mix(in oklab, ...)` so standard and legacy WebKit scrollbar rules never collide); PWA reveal and hero walkthrough animations live in `src/styles/animations.css`.

2. **Establish a strict consumer semantic token contract**:
   - **Shadcn semantic core**: `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `sidebar` (with fixed `--destructive-foreground: #FFFFFF`).
   - **PickItWell brand tokens** (exposed via `@theme inline`): `brand-forest` / `brand-forest-foreground`, `brand-gold` / `brand-gold-foreground`, `brand-ochre`, `brand-cream`, and `brand-link`.
   - **Domain status tokens**: `warning` / `warning-foreground` / `warning-border` (additive highlights) and `danger` / `danger-foreground` / `danger-border` (excluded ingredient warnings and destructive consumer notices).
   - **Botanical elevation & glow utilities**: `shadow-card`, `shadow-card-hover`, `shadow-hero`, and `@utility bg-hero-glow`; typography uses Tailwind's built-in `font-display` instead of `.display-title`.
   - **CTA & surface distinction**: Standard app primary CTAs use `bg-primary text-primary-foreground` (flips from `#1B4332`/`#FBF4E6` in light mode to `#CBE3D4`/`#12241B` in dark mode). Persistent deep-forest headers, heroes, and banners use `bg-brand-forest text-brand-forest-foreground` (stays dark green in both themes), with high-contrast CTAs using `bg-brand-gold text-brand-gold-foreground`.

3. **Consumer-vs-admin theming boundary**:
   - All consumer routes and shared consumer components migrate off raw hexes and redundant `dark:` surface/text/border pairs onto semantic tokens.
   - Admin routes (`src/routes/_protected/admin/*`) and `AdminDataTable.tsx` / `ProductForm.tsx` remain on stock Tailwind utilities (`slate-*`, `red-*`), with only raw hex occurrences in `add-product.tsx` and `ProductForm.tsx` replaced by semantic tokens.
   - Stock primitives in `src/components/ui/*` remain untouched except `sonner.tsx`. `BrandLogo` keeps its intentional `dark:` adaptive layout overrides while swapping `bg-[#1B4332]` for `bg-brand-forest`.

4. **Turnkey `.dark` tokens while locking the app to light mode**:
   - Live dark-mode activation is deferred to a future session. `.dark` custom properties are maintained accurately so enabling dark mode later requires only wiring a theme toggle/provider, while `src/components/ui/sonner.tsx` removes the unconfigured `useTheme()` call and locks `theme="light"` until that provider ships.

## Consequences

- Consumer UI color, contrast, and elevation changes are centralized in `src/styles.css` rather than scattered across component JSX.
- Redundant `dark:` utility pairs are eliminated from consumer components while keeping dark-mode readiness intact.
- When dark mode is enabled in a future change, a `ThemeProvider` must be mounted and `src/components/ui/sonner.tsx` re-connected to the active theme state.
