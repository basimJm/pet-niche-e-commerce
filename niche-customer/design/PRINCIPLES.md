# Customer storefront redesign: principles

Learned from three references (screenshots in `design/references/`, computed facts in `*-facts.json`). We learn rules only; no logos, images, copy or page layouts are copied.

## 1. What each reference teaches

### Wild One (main reference): calm, editorial, photo-led
- Restraint: one neutral surface, pastel flat panels, one accent per section. Photography does the work, UI chrome stays quiet.
- Type: one geometric sans (500 weight for headings), plus a serif only for product names. Scale (px/line-height): h1 40/52, h2 24/31, h3 16/21, body 16/29 (generous), small 13/17.
- Header: announcement bar, then nav left, wordmark centred, search/account/cart right (collapses to menu + wordmark + cart on mobile).
- Hero: 50/50 split on desktop (flat pastel panel with centred headline + two pill buttons beside a full-bleed photo); stacked on mobile (photo first).
- Catalog: 4 columns at 1440, about 50 px page margin, about 8 px gutter, near-square image on a light grey ground, filter pills plus "Sort by" on top.
- Card anatomy: image, corner tag (top-right pastel), name, price (struck old price + new + saving pill), one-line benefit, swatches with "+N".
- Mobile: horizontal scroll rails with "1/7" pager and "View all", 2-up grids, full-bleed lifestyle bands between product rails, big colourful footer wordmark.
- Motion: calm. Transitions 0.1-0.4 s, ease-out / `cubic-bezier(0.25,0.46,0.45,0.94)`.

### Fable Pets: warm, tactile, characterful
- Serif display (56-60 px, line-height 1.0) over photography; lime tag chips and CTA on an off-white, slightly textured ground.
- Pill filters phrased as questions ("Filter by age range, breed"); wide 3-up cards (about 440 px) with generous inner padding; centred wordmark nav.
- Durations short (0.1-0.2 s). Personality comes from type and colour, not motion.

### PAWWW: motion and delight (use sparingly)
- A game-like 3D world, a paw-print loader with a percentage, condensed uppercase headings (36/40 bold), a minimal top nav (Food, Shoes, Clothes, Contact).
- Take only the ideas that are cheap and safe: a branded loader moment, playful micro-interactions (paw/heart pop), big confident headings. Do NOT build a 3D scene (performance, a11y, LCP budget).
- Timings: .15 s standard, .3-.7 s for large reveals, `cubic-bezier(.4,0,.2,1)`.

## 2. Layout rules (tokens, nothing hardcoded)

| Breakpoint | Columns | Gutter | Page margin |
|---|---|---|---|
| mobile < 640 | 4 | 12 | 16 |
| tablet 640-1023 | 8 | 16 | 24 |
| laptop 1024-1439 | 12 | 24 | 40 |
| large 1440-1919 | 12 | 24 | 48; content max 1440 |
| TV >= 1920 | 12 | 32 | auto; content max 1680, fluid type up to +12% |

- Spacing scale (4 px base): 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section rhythm: 64 px mobile, 96 px tablet+, 128 px on large; alternate surface/photo bands.
- Type scale (ratio about 1.25, fluid via `clamp`): display 56/1.0 (serif, hero only), h1 40/1.2, h2 28/1.25, h3 20/1.3, body 16/1.7, small 13/1.5. Max line length 65ch. Headings weight 500-600, never all-caps except tiny labels.
- Radii: pills (buttons, filters, tags) fully rounded; cards 16; images 12-16. Soft, low-contrast shadows only on lift.
- Product grid: 2 columns mobile, 3 tablet, 4 laptop and up (TV 5). Image ratio 4:5 (or 1:1), `object-fit: cover`, reserved aspect box so there is no CLS.
- Colour: warm neutral ground, one hero pastel per category, one strong accent for CTA and sale. Contrast AA in light and dark.

## 3. Motion specs (animate transform and opacity only; honour `prefers-reduced-motion`)

| Interaction | Spec |
|---|---|
| Product card hover/focus/press | card lifts `translateY(-4px)` + shadow fade, 200 ms `cubic-bezier(0.25,0.46,0.45,0.94)`; touch: `:active` scale 0.98, 100 ms |
| Second image on hover | crossfade opacity 250 ms ease-out; on touch devices swipe/dots or nothing (never hover-only info) |
| Image zoom inside card | `scale(1.04)` 400 ms ease-out |
| Buttons | press `scale(0.97)` 100 ms; hover lift 2 px, 150 ms |
| Scroll reveal | opacity 0 to 1 + `translateY(16px)` to 0, 500 ms `cubic-bezier(0.29,0.63,0.44,1)`, stagger 60 ms, once per element, only below the fold, no reveal for LCP image |
| Cart drawer | slides from the inline-end edge, 320 ms `cubic-bezier(0.29,0.63,0.44,1)`, scrim fade 200 ms; focus trapped, Esc closes |
| Page transition | none that blocks content; route change fades main 150 ms |
| Add to cart | button morphs to a check for 1.2 s, cart badge bumps (`scale 1.25` then 1, 300 ms), drawer opens with the new line highlighted; a polite live region announces it |
| Wishlist heart | pop `scale 0.8 to 1.2 to 1` 300 ms |
| Skeletons | shimmer via transform of a gradient layer, 1.4 s linear loop; reduced motion: static tone |
| Reduced motion | all of the above become instant opacity changes (no translate/scale) |

## 4. Proposed page structure

- **Home**: announcement bar; header; hero split (editorial headline, two pills, lifestyle photo); 8 category tiles (photo + label, 2x4 on mobile as rail); "Best sellers" rail with pager; full-bleed lifestyle band with one message; "New arrivals" rail; value props strip (delivery, cash on delivery, returns); reviews/testimonials; newsletter-free footer with large wordmark, links, language and theme.
- **Catalog/category**: breadcrumb, category hero (short, with photo), filter pills (category, price, brand, pet, in stock) opening popovers on desktop and a bottom sheet on mobile, sort control, result count, product grid, pagination or "load more" with URL state, empty and error states.
- **Product page**: gallery (thumbnails column on desktop, swipe snap with dots on mobile, 2nd image first-class), sticky buy box (name, rating, price, variant chips, quantity, add to cart, stock state, delivery note), accordions (description, details, shipping), reviews summary + list, related rail, sticky add-to-cart bar on mobile.
- **Cart drawer** (not a page for quick edits; `/cart` remains as full page and fallback): line items with image, variant, qty stepper, remove; subtotal; free-delivery progress; primary "Checkout"; empty state with suggestions.
- **Checkout**: single page, two columns on desktop (form left, sticky summary right), one column on mobile with a collapsible summary on top. Steps: contact (phone verified), address (saved or new with map/location), delivery note, payment (cash on delivery), review. Inline validation, Idempotency-Key, expected total check, clear success screen with order number and tracking link.
- **Account**: left menu on desktop, list on mobile; sections: overview, orders (status stepper with customer labels, cancel), addresses, wishlist, notifications, my reviews, profile/language. Every section has skeleton, empty, error.

## 5. Arabic RTL must differ

- Use logical CSS (`margin-inline`, `inset-inline`, `text-align: start`); mirror layout: nav, drawer entry side (from the left), breadcrumbs separators, carousels' direction and pager, progress bars, chevrons and back arrows. Do not mirror: logos, photos, numerals within phone numbers, media controls, checkmarks.
- Arabic type needs more height: body line-height 1.8-1.9, headings 1.35; no letter-spacing, no uppercase tricks, no italics; weights 500-700 (thin Arabic weights fail contrast). Pair the Latin display face with a matching Arabic face (for example IBM Plex Sans Arabic or Noto Kufi); the serif display in Latin becomes a bold Naskh/Kufi in Arabic.
- Numbers: follow the locale setting (Western digits by default, decision recorded in STATUS), currency symbol placement per locale from config.
- Photos with text direction (dog facing a side) may be flipped only when no text or brand marks are visible; hero compositions put copy on the inline-start side in both languages.
- Test every screen in both languages with axe and visual snapshots.

## 6. Photos
`public/mock/photos/` holds 58 Unsplash-licence images (23 products x 2 views, 4 lifestyle, 8 category tiles) with `LICENSES.md`. Mock/sample only; real catalog images come from the backend/CDN.
