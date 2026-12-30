# Design system

One system, two directions. `packages/ui` owns tokens and components; each app only picks a direction and composes pages. Rebrand through the brand config in `packages/core/src/brand.ts` (name, logo, colors, fonts, contacts, SEO); never hardcode a color, size, text or font in an app.

## Directions
| Direction | App | Feel |
| --- | --- | --- |
| `meadow` | customer | Calm oat paper, deep forest ink, one clay accent. Editorial, photo-led, soft corners (16/28 px), borderless cards, large serif display type. Principles taken from wildone.com (calm palette, generous whitespace, strong photography) and the PAWWW motion ideas (image zoom, card lift, scroll reveals), not their assets. |
| `console` | admin | Quiet neutral surfaces, ink buttons and one indigo accent. Dense, hierarchy by type and space, hairline borders only where rows or panels need separating (Shopify Polaris and Linear principles). Tight corners (6/8/12 px). |

An app fixes its direction in the root layout: `<script dangerouslySetInnerHTML={{ __html: createPreferencesScript('console') }} />` (customer uses the default `meadow`). The user only chooses the theme (light or dark); it is stored as `{ theme }` in `localStorage` and applied before first paint.

## Tokens (all in `packages/ui/src/*.css`)
- **Color:** `--color-bg, surface, surface-2, surface-3, text, muted, primary, on-primary, accent, accent-soft, sage, border, focus, danger, success, warning, info, overlay` per direction and theme. Text colors must be AA on their surfaces (the Playwright axe tests check every screen).
- **Type:** fonts come from `--font-display` and `--font-body`. Scale: `--font-size-xs .75`, `sm .875`, `md 1`, `lg 1.125`, `xl`, `2xl`, `3xl`, `hero` (fluid `clamp`). Line heights `--line-tight 1.1`, `--line-snug 1.3`, `--line-body 1.6`. Arabic never uses letter-spacing or uppercase.
- **Fonts (D-15):** Latin display Fraunces (customer) and Inter body; Arabic display Noto Serif Arabic (customer) and IBM Plex Sans Arabic body (both apps). The admin uses the body font for headings. Loaded with `next/font` and mapped to `--font-display-latin`, `--font-display-arabic`, `--font-body` by the app layout.
- **Space:** 4 px base: `--space-1 .25rem` ... `--space-10 9rem`. Page gutter `--gutter` 16/24/32 px. Section rhythm: `--space-8` vertical on customer pages.
- **Radius:** `--radius-xs/sm/md/lg` per direction; pills use 999px.
- **Shadow:** `--shadow-card`, `--shadow-lift` (card hover), `--shadow-pop` (drawers).
- **Motion:** `--motion-fast 140ms` (press, color), `--motion-base 260ms` (hover, drawers), `--motion-slow 560ms` (reveals, image zoom). Easings `--ease-out` (default), `--ease-in-out`, `--ease-spring`. Animate only `transform` and `opacity`. `prefers-reduced-motion` removes all lifts, zooms, reveals and shimmer.
- **Breakpoints and containers:** mobile first. 48rem (tablet), 80rem (laptop), 120rem (large, container 96rem), 160rem (TV, container 120rem, root text scaled up).

## Components (`@niche/ui`)
Buttons (`Button`, `ButtonLink`: variants primary, secondary, accent, ghost, danger; sizes sm, md, lg, icon; `block`, `loading`), `Icon` (stroke set, mirrors direction arrows in RTL), `Tag`, `Panel`, `Price`, `Rating`, `QuantityStepper`, `Section`, `TextField`, `TextAreaField`, `SelectField`, `PageHeader`, `Stat`, `Avatar`, `Timeline`, `ProductCard` (second photo on hover and focus, lift, image zoom, quick action slot that is always visible on touch, badge, sold-out), `ProductCardSkeleton`, `Skeleton`, `StateMessage` (empty, error, success), `Reveal` (scroll reveal that never hides above-the-fold or SSR content), `Drawer` (end or bottom sheet, Escape, focus return), `PreferencesControl`. Admin table, tabs and shell are CSS classes (`ui-table-wrap`, `ui-table`, `ui-tabs`, `ui-page-header`).

## Interaction rules
- Hover (pointer) and focus-within lift cards 6 px, zoom the photo 5 % and crossfade to the second photo; touch devices get the same lift while pressed and the quick action is always shown.
- Press feedback: buttons scale to .97; the stepper to .88. Add to cart confirms with a button state change plus an announced status message.
- Drawers slide from the inline end (mirrored in RTL); bottom sheet on request.
- Every data screen has skeleton, empty, error and success states.

## Photos
Mock photos are licensed for free use (Unsplash, Pexels or CC0), stored in each app's `public/mock/photos/` with a `LICENSES.md` listing source, author and licence. They are never hotlinked.
