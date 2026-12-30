# Admin design principles

Learned from public references only (Shopify Polaris docs: Table, Badge, Banner, Empty state, Page, Section; Linear's public site and docs). Screenshots in `references/` (1440 and 390 px). Nothing is copied: no logos, images, copy or layouts. Values are proposals, to be mapped to `hearth` tokens from `@niche/ui`; nothing is hardcoded in components.

## What the references teach
- **Hierarchy comes from type weight, size and space, not from boxes.** Polaris pages are one column of sections separated by whitespace and a hairline; Linear's app is near-monochrome with one accent and subdued chrome (sidebar and toolbars are quieter than content).
- **Few borders.** Use a surface step (background tone) or a 1px hairline in a low-contrast colour. Never box inside a box inside a box. One shadow level only for floating layers (menus, dialogs, toasts).
- **Tables are the product.** Compact rows, text-only headers, muted secondary text, status as a small badge, actions revealed on hover or in a trailing menu.
- **Navigation is stable and quiet.** Fixed sidebar with icon plus label, current item marked by tone and an inline-start indicator, groups with small uppercase labels. Filters sit directly above the table as pills, not in a separate panel.
- **Empty states explain and offer one action** (heading, one sentence, one primary button; different copy for "nothing yet" and "no results for this filter").
- **Motion is short and functional**; it explains where something came from, never decorates.

## Layout and app shell
- Breakpoints: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536. Content max width 1280 (tables may go full width of the content area).
- 4px base grid. Spacing scale: 4, 8, 12, 16, 24, 32, 48.
- **Desktop (>= lg):** sidebar 240 px (collapsible to a 56 px icon rail, persisted), topbar 56 px, content padding 24 px (32 px at `xl`). Sidebar and topbar are sticky.
- **Tablet (md):** rail 56 px by default, expands as overlay.
- **Mobile (< md):** no sidebar; topbar 56 px with menu button opening a drawer (inline-start edge), bottom safe-area respected, content padding 16 px. Tables become card lists (see below).
- **Topbar:** breadcrumb or page context at inline-start; global search button (opens the command palette, shows `Ctrl/Cmd K`), notifications, language switch, theme switch, user menu at inline-end.
- **Page header:** title (h1, 24/32 semibold), optional status badge, subtitle or meta (13/20 muted) below; primary action at inline-end (one primary per page), secondary actions as ghost buttons, overflow in a menu. Back link above the title on detail pages. Sticky on scroll for edit pages so Save stays reachable.
- **Sections:** a page is a vertical stack of sections with 24 px gap. A section is a surface with 12 px radius, 1px hairline, 16-20 px padding; title 14/20 semibold, optional action at inline-end. Detail pages use two columns at `xl` (main 2fr, aside 1fr, gap 24), one column below.

## Type scale (dense UI)
Font from tokens (Arabic and Latin families paired, same x-height). Sizes: 12/16 caption and badges, 13/20 table cells and secondary, 14/20 body and controls, 16/24 section titles, 20/28 page title (mobile), 24/32 page title, 28/36 KPI numbers. Weights: 400 body, 500 labels and table headers, 600 titles. Numbers use tabular figures. Never go below 12 px. Line length for prose under 70ch.

## Colour and badges
- Neutral surfaces: page, surface, surface-raised, hover, selected (a tint of the accent at 8-10%). Text: primary, secondary (>= 4.5:1), disabled. All pairs must pass WCAG AA in light and dark.
- One accent (brand) for primary actions, focus and selection. Semantic: success, warning, danger, info, neutral; each with `fg`, `bg` (subtle), `border`.
- **Badge:** 20 px tall, 8 px horizontal padding, radius full, 12/16 medium, optional 6 px dot. Subtle background plus strong text; never colour alone: always the text label (and a dot or icon for colour-blind users).
- Order status mapping: NEW info, CONFIRMED/SUPPLIER_ASSIGNED/SUPPLIER_ACCEPTED/PREPARING info-dark, READY_FOR_PICKUP/OUT_FOR_DELIVERY warning, DELIVERED success, CANCELLED/REJECTED/DELIVERY_FAILED danger, RETURNED/REFUNDED neutral. Stock: in stock success, low warning, out danger. Published success, draft neutral.

## Table anatomy
- Container: surface, hairline border, 12 px radius, `overflow` clipped, header does not scroll away (sticky within its scroll area).
- Toolbar above rows (inside the same surface): tabs or saved views, search, filter pills, sort, column menu, density. Bulk bar replaces the toolbar when rows are selected.
- Row height: 48 px default, 40 px compact, 64 px with thumbnail. Cell padding 12 px inline. Header row 36 px, 12/16 medium, secondary colour, no background fill (or a very subtle one), sort icon on hover and when active.
- Alignment: text start-aligned; **numbers, money and counts end-aligned** (physically right in LTR, left in RTL; use logical `text-align: end`), tabular figures; dates start-aligned; status and badges start-aligned; actions column end-aligned, fixed width. Money always via `formatMoney`; keep the currency unit in the header, not in each cell, when all rows share it.
- Primary column (name, order number) is a link, semibold 500, truncates with ellipsis and a tooltip; secondary line (phone, SKU) in muted 12/16 below.
- Hover: row background `hover`; whole row clickable to details except interactive cells. Focus: 2px accent ring inset. Selected: `selected` tint plus checkbox.
- Selection: checkbox column 40 px at inline-start; shift-click range; header checkbox selects page, then offers "select all N". Bulk bar: sticky at the top of the table, shows count, actions, clear.
- Pagination: server-side, footer with range text ("1-25 of 340"), previous/next, page size select (25/50/100). Page number and sort live in the URL.
- Responsive: below `md`, rows become cards (primary, status badge, 2-3 key facts, chevron); filters collapse into a "Filters" button opening a bottom sheet. No horizontal scroll for core data.
- States: skeleton rows (same height as real rows, 6-8 of them, shimmer on opacity only), empty ("nothing yet" with create action; "no results" with clear-filters action), error (message from the API, retry button, keeps the toolbar).

## Filters, search and tabs
- **Tabs / saved views** above the toolbar for the main partition (for orders: All, New, Needs action, In delivery, Delivered, Cancelled) with counts as muted numbers. Underline-free pill or text tabs, selected tone and weight; keyboard arrows move.
- **Search:** one input at the start of the toolbar, 36 px tall, search icon, `/` focuses it, debounced 300 ms (config), clear button; searches the primary fields shown in its placeholder.
- **Filters:** "Add filter" button opens a menu of fields; each applied filter becomes a removable pill ("Status: Delivered"). A "Clear all" ghost button appears when any filter is on. The URL carries all state. Sort is the header click plus a sort menu on mobile.

## Forms
- Single column, max width 640 inside a section; two columns only for short related fields (first/last name). Label above the control (13/20 medium), optional help text below (12/16 muted), error text replaces help (danger colour plus icon, linked with `aria-describedby`). Controls 36 px high (40 on touch). Required marked in the label text, not just an asterisk.
- Validate on blur and on submit; map API `error.details` to fields; show a summary alert at the top focusing the first invalid field. Save button disabled only while submitting, shows a spinner; unsaved-changes guard on edit pages (sticky save bar: "Unsaved changes" with Discard and Save).
- Bilingual fields (ar/en) sit side by side as a tabbed pair on mobile; Arabic input uses `dir="rtl"` regardless of UI locale.

## Drawers, modals, menus
- **Modal** for short confirm or create (max 480 / 640 wide), **drawer** (inline-end, 480 wide, full screen on mobile) for editing a record without leaving the list. **Confirm dialog** states the consequence, names the object, destructive button uses danger and is not the default focus.
- Focus trap, `Esc` closes, focus returns to the trigger, scroll locked, backdrop 40% scrim. Menus open on click, arrow-key navigation, typeahead.

## Toasts and banners
- Toasts bottom inline-end (bottom centre on mobile), 4 s success, 8 s error (errors also persist an inline message), max 3 stacked, `role="status"` (errors `role="alert"`), pause on hover, optional Undo action. Banners (inline, top of page or section) for persistent states: new version available, backend degraded, order cannot be changed.

## Skeletons, empty and error states
- Skeleton mirrors the final layout (same heights, no layout shift); shimmer animates opacity only; replaced after data (min display 200 ms to avoid flicker).
- Empty state: 48 px icon (line style), 16/24 semibold heading, 14/20 muted sentence, one primary action; centred in the section with 48 px vertical padding.
- Error state: friendly heading, API `error.message`, `Retry`; request id in a "Details" disclosure. Never show stack traces or tokens.

## Keyboard
- `Cmd/Ctrl K` command palette (navigate to screens, search orders by number, create product, switch language/theme). `?` opens a shortcut cheat-sheet.
- Lists: `j`/`k` move the active row, `Enter` opens, `x` toggles selection, `/` focuses search, `[` and `]` previous/next page, `Esc` clears selection. Go-to chords: `g` then `o` orders, `p` products, `c` customers, `d` dashboard. Shortcuts are disabled inside inputs and never the only way to do something. Arrow keys in RTL follow the visual direction (`ArrowRight` moves to the previous item in RTL where horizontal).
- Visible focus ring on everything (2px accent, 2px offset), skip-to-content link, landmarks (nav, main, search), logical tab order.

## Motion
Transform and opacity only; all durations come from tokens; everything is disabled or replaced by a plain fade under `prefers-reduced-motion`.
- Hover and press feedback: 120 ms, `ease-out`.
- Menus, tooltips, popovers: 140 ms fade plus 4 px translate, `cubic-bezier(0.2, 0, 0, 1)`.
- Modal: 180 ms scale 0.98 to 1 plus fade; drawer: 240 ms translate from the inline-end edge (mirrors in RTL), `cubic-bezier(0.2, 0, 0, 1)`; exit 120 ms.
- Toasts: 200 ms translate Y 8 px plus fade in, 120 ms out.
- Skeleton shimmer: 1.4 s linear loop on opacity.
- Page transitions: none (instant); row reorder or filter change: 120 ms fade of the table body.
- Number changes in KPI cards: no counting animation.

## Proposed screens

### Dashboard
1. Page header: "Dashboard" plus a date-range control (Today, 7 days, 30 days) at inline-end.
2. **KPI strip** (4 cards, one row at `xl`, 2x2 at `md`, stacked scroll-snap row on mobile): Orders, Revenue (formatMoney), Average order value, Pending action. Each: label 13 muted, value 28 semibold, delta badge versus previous period, 40 px sparkline. Cards are links to the filtered list.
3. **Chart section** (2/3 width): revenue and orders over time, line plus area, tooltip with exact values, table fallback toggle for accessibility. Aside (1/3): orders by status as a horizontal bar list.
4. **Recent orders** (2/3): compact table of 8 rows (number, customer, status, total, age) with "View all". **Needs attention** (1/3): list of items: orders waiting for confirmation, failed deliveries, low-stock products, reviews to moderate, each with a count and link.
5. **Low stock** list: thumbnail, name, remaining (danger badge at 0), reserved, "Restock" link.
Empty state when no data yet: welcome card with the three next steps (add product, add supplier, share the store).

### Orders list
Page header (title, export if available). Tabs by status group with counts. Toolbar: search (order number, customer name or phone), filters (status, supplier, delivery area, date range, total range), sort. Columns: checkbox, order number (link), date (relative with absolute tooltip), customer (name plus phone), area (area, city), status badge, supplier(s), total (end-aligned), row menu. 48 px rows, 25 per page. Mobile: cards with number, badge, customer, total.

### Order details
- Header: order number, status badge, created date; primary action = the next allowed transition from the state machine; other allowed actions in an overflow menu; disallowed actions are absent, never shown disabled without explanation. Back link to the list.
- Main column: **Items** section (thumbnail, name, variant, qty, unit price, line total; totals block with subtotal, delivery fee, total, all end-aligned); **Timeline** section (vertical, newest first or last, actor chip, status, note, timestamp; dot colour follows the status tone); **Supplier and delivery** attempts section with costs.
- Aside column: **Customer** (initials avatar, name link, phone, orders count), **Delivery address** (recipient, city/area, street, notes, copy button), **Stock reservation** (per item: reserved, released, committed with a status badge and the time it expires or was released), **Payment** (cash on delivery, amount to collect, collected state), **Internal notes**.
- Actions open a confirm dialog or drawer that asks only for what the action needs (reason, cost, return kind). After success: toast, header and timeline refresh in place.

### Products list
Tabs (All, Published, Draft, Out of stock). Toolbar: search (name, SKU), category and supplier filters, sort. Columns: checkbox, thumbnail 40 px plus name (link) and SKU, category, status badge, stock (end-aligned, danger when 0, warning when low), price (end-aligned), updated. Bulk bar: publish, unpublish, change category. Primary action "Add product".

### Product edit
Two columns. Main: Title and description (ar/en tabs), Media (grid with drag reorder, first is cover, upload with progress and replace), Pricing (price, compare-at, cost; margin shown read-only), Inventory (stock, low-stock threshold, reserved read-only), Variants if any. Aside: Status (published toggle), Category, Supplier, Tags, SEO preview. Sticky save bar with unsaved-changes state; delete in the overflow menu with confirm.

## RTL notes
- Use logical properties only (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align: start/end`, `border-start-*`); no `left`/`right`.
- The whole shell mirrors: sidebar at the right, drawers slide from the left in RTL (inline-end = left), toasts bottom-left.
- Mirror directional icons (chevrons, arrows, back, undo, progress); do not mirror logos, clocks, checkmarks, media controls or charts' time axis (time still runs oldest-to-newest, but in RTL the axis starts at the right: follow product decision, default mirrored).
- Numbers: Western digits by default (tokens may switch), wrapped in `<bdi>` for phone numbers, order numbers, SKUs and money so signs and units do not flip; money format from `formatMoney`, three decimals for JOD.
- Mixed text: set `dir="auto"` on user-generated content; Arabic and English product names can appear in the same row.
- Arabic text needs more line height (about +0.1) and no letter-spacing or uppercase transforms; section labels are not uppercased.
- Keyboard arrows follow visual direction; `j/k` stay as is.
- Test every screen in `ar` and `en`, light and dark, 390 and 1440 px.
