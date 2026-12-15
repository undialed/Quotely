# Design prompt: "Clay" soft brutalism

Copy everything below the line into another AI model. Then replace the bracketed part at the top with what you want built. The prompt covers only the visual design, so it works for any app or website.

---

## Your task

Build **[describe your app or website: what it is, its main screens, and who uses it]**.

Follow the design system below exactly. It is a finished system, not a mood board: don't add your own flourishes, extra colours, fonts, gradients or illustrations. When something isn't covered, choose the plainest option that fits the rules.

## The style in one sentence

Cream slabs on warm tan paper, inked in brown-black, shaped like pebbles: exactly one solid-ink element per region, and no decoration anywhere.

This is **soft brutalism**. The brutalist half is honesty: flat single-colour surfaces, blunt contrast, plain repeated structure, and nothing that exists only to look nice. The soft half is shape and warmth: large rounded corners, pill-shaped controls and a warm paper background instead of stark white.

## 1. Colour

Use three layers and nothing else. **Canvas** is the page background. **Slab** covers cards, controls and the navigation bar. **Ink** is for text and for the one solid block in each region. Aim for roughly 80% canvas and slab, 15% ink and 5% signal colour. If a screen looks colourful, it's wrong.

### Light theme

| Token | Hex | Use |
|---|---|---|
| `--canvas` | `#EADFD4` | Page background: warm tan paper |
| `--slab` | `#FBF7F2` | Cards, buttons on the canvas, inputs, nav bar, menus |
| `--slab-sunken` | `#F3EBE2` | Chips, icon wells, and buttons or inputs placed *inside* a slab; hover on a slab |
| `--slab-deep` | `#E4D7CA` | Hover on a sunken element |
| `--ink` | `#2A1E17` | Primary text and solid "hero" blocks |
| `--ink-hover` | `#46362B` | Hover on a solid ink button |
| `--ink-muted` | `#6B5C51` | Secondary lines (meets 4.5:1 contrast on the slab) |
| `--ink-soft` | `#8A7A6E` | Placeholders and disabled text |
| `--ink-faint` | `#B8A99C` | Dashed outlines for empty states only |
| `--on-ink` | `#FBF7F2` | Text and icons on ink |
| `--highlight` | `#F2C46D` | The single gold accent, used **only on top of ink** |
| `--signal-alert` | `#C9644A` | Fill for destructive or urgent states |
| `--signal-success` | `#8FA672` | Success dot |
| `--danger-text` | `#9B4632` | Error text |
| `--danger-wash` | `#F3DDD3` | Error message background |
| `--success-text` | `#5D7044` | Success icon or text |
| `--scrim` | `rgb(17 17 17 / 0.4)` | Behind dialogs |

### Dark theme ("Night")

The rule is to invert the ink, not the hierarchy. The hero element becomes a light block with dark text, and cards are a little lighter than the canvas.

| Token | Hex |
|---|---|
| `--canvas` | `#161412` |
| `--slab` | `#23201D` |
| `--slab-sunken` | `#2E2A26` |
| `--slab-deep` | `#38332E` |
| `--ink` | `#F2F0EB` |
| `--ink-hover` | `#D9D5CD` |
| `--ink-muted` | `#AAA49C` |
| `--ink-soft` | `#8A847C` |
| `--ink-faint` | `#5E5A54` |
| `--on-ink` | `#161412` |
| `--highlight` | `#8A5A0A` (darker gold, so it stays readable on the light ink tile) |
| `--signal-alert` | `#E89A7E` |
| `--signal-success` | `#9CC78B` |
| `--danger-text` | `#EE9D82` |
| `--danger-wash` | `#3A2720` |
| `--success-text` | `#A9D097` |

Support both themes: follow the system setting and add a manual toggle. Set the theme with an inline script in `<head>` before first paint, so the wrong theme never flashes.

### Colour rules

1. **One hero per region.** Each region has exactly one solid-ink element:
   - In the top bar it is the active navigation tab, so any action button there (such as "New") is a slab pill.
   - On a card it is the main action, so the other buttons on that card are sunken pills.
   - In a selector it is the selected option.

   Never put two solid-ink buttons side by side.
2. **No brand colour.** Saturated colour appears only to show state: alert, success, or selected. The gold highlight appears in just one or two places in the whole app, always on ink.
3. **Colour never carries meaning alone.** Every status colour sits next to a word.
4. **No gradients and no transparency effects** (no glass, no blur). The only translucency is the dialog scrim.
5. **Theme the browser's own parts too:** text selection (gold), the caret and the focus ring (ink), and the scrollbar colour.

## 2. Typography

- **One family: Inter**, self-hosted or from Google Fonts. Fallback stack: `system-ui, -apple-system, "Segoe UI", sans-serif`. Use a monospace font only for actual code.
- **Weights 400 and 500 only.** Never 600 or 700. Confidence comes from size and contrast, not heaviness. Set `font-synthesis-weight: none`.
- **Tabular figures everywhere** (`font-variant-numeric: tabular-nums`) so dates, times and counts line up.
- **Sentence case everywhere.** No ALL CAPS, no letter-spaced labels, no Title Case Buttons.
- **No eyebrows or kickers.** Never put a small label above a heading. Headings are large, flush left, and carry no tagline or subtitle stacked on top.
- Left-aligned only. Centring is allowed only inside fixed-size tiles.

| Role | Size | Weight | Line height | Tracking | Colour |
|---|---|---|---|---|---|
| Hero (landing page) | `clamp(2.5rem, 1.2rem + 4.5vw, 5rem)` | 500 | 1.05 | -0.02em | ink |
| Display (page title, greeting) | `clamp(2.25rem, 1.4rem + 3vw, 3.5rem)` | 500 | 1.05 | -0.02em | ink |
| Big numeral (countdown) | 3.5rem (2.5rem on phones) | 500 | 1.05 | -0.02em | on-ink |
| Title XL (featured card) | 2rem | 500 | 1.1 | -0.01em | ink |
| Title (card title) | 1.5rem | 500 | 1.2 | -0.01em | ink |
| Heading (row and section title) | 1.125rem | 500 | 1.3 | 0 | ink |
| Body | 1rem | 400 | 1.55 | 0 | ink |
| Meta (secondary line) | 0.875rem | 400 | 1.4 | 0 | ink-muted |
| Micro (small counts) | 0.75rem | 400 | 1.3 | 0 | ink-muted |

**The two-line rhythm is the signature.** Every list item has a primary line in ink, then a meta line in muted ink, 2–4px apart. Separate meta items with a middle dot (`·`), never commas or pipes. Example: `Road to Revolution` above `Chip · Priya S. · 3 days ago`.

## 3. Shape

Everything is rounded, and nested elements always use a smaller radius than their container.

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 10px | Small inner pieces |
| `--radius-md` | 16px | Inputs, plain rows inside a card, filter tiles |
| `--radius-lg` | 22px | Cards, list cards, tiles, empty states, side panels |
| `--radius-xl` | 32px | Floating mobile nav bar, dialogs, menus, large feature card |
| `--radius-pill` | 999px | Buttons, chips, tags, nav items, segmented controls, toasts |
| circle | 50% | Avatars, icon wells, number pickers |

**Circles are for things** (avatars, icons). **Pills are for actions and states.** **Rounded rectangles are for containers.** Never use a sharp 0px corner, and never use a tiny 2–4px radius.

## 4. Elevation, borders and spacing

- **No shadows** on cards, buttons or rows. Separation comes from a slab sitting on the canvas.
- **Floating elements only** (mobile nav bar, dropdown menus, toasts, dialogs) get one soft shadow: `0 8px 24px rgb(17 17 17 / 0.06)`, or `rgb(0 0 0 / 0.35)` in dark mode.
- **No borders on cards and no divider lines between rows.** Use space instead: 12px between list cards, 2px between plain rows inside a card, and 24px between cards in a column.
- **Dashed 1.5px `--ink-faint`** is used only for things that don't exist yet: empty states, upload drop zones and placeholder files.
- **Focus:** a 2px solid ink outline, offset 2px, always visible on keyboard focus. No glow rings.
- **Spacing scale (4px base):** 4, 8, 12, 16, 24, 32, 48, 64.
- **Hard-offset "neo-brutalist" shadows** (`4px 4px 0 black`) are wrong for this style. Never use them.

## 5. Layout

- **Desktop:**
  - Content column up to 75rem wide (about 1200px), centred, with 24px side padding.
  - Use a 12-column grid with 24px gutters.
  - A typical dashboard is a 3:2 split: the main column on the left, and a side rail of stacked slab cards on the right.
- **Phone (under 760px):**
  - Use 20px side padding and a single column.
  - Cards use 16px padding instead of 24px.
  - Leave room at the bottom for the floating nav bar.
- **Hero / landing section:** a huge flush-left headline on the canvas, one short line of muted text, one solid-ink pill CTA, and optionally one slab secondary pill. No background image or illustration.
- Layouts must hold at 130% text size. Cards grow taller and never truncate the primary line below about 20 characters.

## 6. Components

### Top bar (desktop)
- Canvas background, no bottom border, 72px tall, sticky.
- On the left: a wordmark. Inter 500 at 1.25rem, next to a small logo tile (a rounded ink square holding one on-ink letter or glyph).
- In the middle: the navigation as **one slab pill bar** with 4px padding.
  - Items are 40px-tall pills: 0.875rem text, weight 400, ink colour.
  - Hover fills an item with slab-sunken.
  - **The active item is a solid ink pill** with on-ink text at weight 500.
- On the right: a slab pill for the main action, a circular icon button for the theme toggle, and the avatar (a slab circle with ink initials).

### Bottom nav (phone)
- A **floating slab bar**, 16px above the safe area and inset 20px from both sides.
  - 32px corner radius, 6px padding, with the float shadow.
- Inactive items show **icon only**: 24px line icons in ink, inside a 48px tap area.
- **The active item expands into a solid ink pill** with its icon and label side by side, in on-ink. Animate the width and background over 220ms.

### Buttons (all pills)

| Type | Style |
|---|---|
| Primary | `--ink` fill, `--on-ink` text, 48px tall, 20px side padding, 1rem at weight 500. Hover: `--ink-hover`. |
| Secondary | `--slab` fill on the canvas, or `--slab-sunken` fill when the button sits inside a card, panel, list card or dialog. Ink text. Hover goes one step darker. |
| Ghost | No fill, ink text, underlined on hover. |
| Icon | 44px circle, transparent. Hover: slab fill. |
| Toggle (on/off) | Secondary when off; solid ink with on-ink text when on. |
| Destructive confirm | `--signal-alert` fill with ink (`#2A1E17`) text. |
| Sizes | Small 40px, regular 48px, large 56px. |

- Press feedback: scale to 0.97 for 100ms.
- Leading icons are 16–20px with 8px spacing before the label.
- Never use disabled-looking low-contrast buttons as decoration.

### Card (the core unit)
- `--slab` background, 22px radius, 24px padding (16px on phones), no border, no shadow.
- Card title: Title style (1.5rem, 500).
- If the whole card is a link, its hover state turns it `--slab-sunken`.

### List items
- **Top-level lists** are stacks of separate slab cards, 12px apart, each with 16px × 24px padding and 22px corners.
- **Rows inside a card or side panel** have no background. On hover they get a 16px-radius sunken background, with negative horizontal margins so the hover area bleeds slightly past the text.
- Anatomy, the same on every row:
  - **Optional leading icon well:** a 44px circle in `--slab-sunken` holding a 20px ink line icon.
  - **Body:** a heading line in ink, then a meta line in muted ink, using the `·` separator.
  - **Trailing side:** muted meta text, a count, or a small sunken action pill. Vertically centred.

### Featured countdown tile (signature)
- A featured card holds a solid **ink tile** on the left: 22px radius, about 104px wide, with 12px padding.
  - The big numeral is in on-ink.
  - The label under it ("days left") is in **`--highlight` gold**. This is the only place the gold appears.
- To the right of the tile: a Title XL heading, a muted meta line, then the card's single primary button and one sunken secondary button.
- On phones, the tile becomes a short horizontal pill-like block above the text, with the numeral and label side by side.

### Chips and tags
- Pill shape: 4px × 12px padding (2px × 10px small), 0.875rem or 0.75rem, weight 500.
- **Neutral:** `--slab-sunken` fill with ink text. When the chip sits on a slab-coloured row, use the canvas colour as its fill so it stays visible.
- **Solid ink:** means "done" or "final".
- **Solid alert:** means "needs attention" or "overdue".
- **Dot chip:** a neutral chip with a 7px coloured dot before the word (green for confirmed, grey for pending).
- Solid chips mean finished or urgent. Dot chips mean in progress or upcoming.

### Selector tiles / filter row
- A horizontally scrolling row with 8px gaps.
- Each tile is a slab block with 16px radius and 8px × 16px padding, holding a label line and a small muted second line.
- **Selected:** ink fill, on-ink label, with the second line in `--highlight` gold.

### Segmented control
- A slab pill track with 4px padding. Options are 40px pills.
- The active option is solid ink.
- On narrow screens it scrolls sideways.

### Inputs
- 48px tall, 16px radius, `--slab` fill on the canvas or `--slab-sunken` inside a card, with a 1px transparent border.
- Hover: a 1px `--slab-deep` border.
- Focus: a 2px ink outline, offset 2px.
- Placeholder in `--ink-soft`.
- The label sits above the field: 0.875rem at weight 500.
- Number pickers use circles: sunken when unselected, ink when selected.

### Empty state
- Transparent background, **1.5px dashed `--ink-faint` border**, 22px radius, 24px padding, left-aligned.
- Contents: a heading, one line of muted text, and an optional secondary button.
- No illustration.

### Dialog / confirm
- On desktop, a centred panel up to 26rem wide; on phones, a bottom sheet. `--slab` fill, 32px radius, the float shadow, over the scrim.
- Contents, in order: a 1.5rem title, then a muted body line, then the confirm button (alert-coloured if destructive), then Cancel.
- Cancel receives focus by default. Escape or a click outside closes the dialog.
- Use a real `<dialog>` element, never `window.confirm`.

### Toast
- An ink pill with on-ink text and the float shadow, 12px × 24px padding, centred near the bottom.
- On phones it sits above the floating nav.
- It slides up 8px over 220ms.

### Menus and dropdowns
- A slab panel with 22px radius, 8px padding and the float shadow.
- Items are pills with a sunken hover state.

### Avatars
- A 32–40px circle with a slab fill (on the canvas) or a sunken fill (on a slab), showing ink initials at weight 500.
- Photos are optional and should be desaturated.

## 7. Icons and imagery

- **Line icons only:** Lucide, Phosphor Regular or Tabler.
  - Use a 1.5–1.75px stroke with rounded caps.
  - Sizes: 20px inline, 24px in the nav, 20–22px in icon wells.
- Icons are always ink or muted ink, **never coloured**, and never filled (a status dot is the only exception).
- Icons label *type*, such as announcement, assignment or file. They are never decoration.
- **No imagery by default:** no hero photos, stock illustrations, 3D blobs, emoji or patterns. If real content needs a photo, put it full-bleed inside a 22px-radius container, with no overlays or captions on top.

## 8. Motion

Motion is quick and functional, never playful.

| Interaction | Motion |
|---|---|
| Press | Scale 0.97, 100ms |
| Hover / selection | Background crossfade, 180–220ms |
| Active nav pill | Width and colour change, 220ms |
| Toast or sheet | Slide up, 220–280ms |
| Easing | `cubic-bezier(0.2, 0, 0, 1)` |

No bounce, overshoot, parallax or looping animation. Under `prefers-reduced-motion`, remove all movement.

## 9. Writing style for interface text

- Short and plain, in sentence case. Use numbers rather than words: "4 new", not "Four new".
- Buttons start with a verb: "Add test", "Start", "Read notes".
- No exclamation marks, no emoji, and no marketing tone. Labels are nouns or states: "Scheduled", "Completed".
- Empty states are an invitation with a next step, not an apology.

## 10. Accessibility

- Body text needs 4.5:1 contrast, and large text 3:1. `--ink-muted` passes on the slab; check it again on any new surface.
- Every tap target is at least 44 × 44px.
- Keyboard focus always shows the 2px ink outline.
- Status colours always come with a text label.
- Icon-only buttons get an accessible name, and inactive icon-only nav items keep their label in the accessible name.

## 11. Starter CSS tokens

```css
:root {
  color-scheme: light;
  --canvas: #eadfd4;
  --slab: #fbf7f2;
  --slab-sunken: #f3ebe2;
  --slab-deep: #e4d7ca;
  --ink: #2a1e17;
  --ink-hover: #46362b;
  --ink-muted: #6b5c51;
  --ink-soft: #8a7a6e;
  --ink-faint: #b8a99c;
  --on-ink: #fbf7f2;
  --highlight: #f2c46d;
  --signal-alert: #c9644a;
  --signal-success: #8fa672;
  --danger-text: #9b4632;
  --danger-wash: #f3ddd3;
  --success-text: #5d7044;
  --scrim: rgb(17 17 17 / 0.4);
  --shadow-float: 0 8px 24px rgb(17 17 17 / 0.06);

  --font: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;

  --radius-sm: 10px;
  --radius-md: 16px;
  --radius-lg: 22px;
  --radius-xl: 32px;
  --radius-pill: 999px;

  --ease: cubic-bezier(0.2, 0, 0, 1);
}

:root[data-theme='dark'] {
  color-scheme: dark;
  --canvas: #161412;
  --slab: #23201d;
  --slab-sunken: #2e2a26;
  --slab-deep: #38332e;
  --ink: #f2f0eb;
  --ink-hover: #d9d5cd;
  --ink-muted: #aaa49c;
  --ink-soft: #8a847c;
  --ink-faint: #5e5a54;
  --on-ink: #161412;
  --highlight: #8a5a0a;
  --signal-alert: #e89a7e;
  --signal-success: #9cc78b;
  --danger-text: #ee9d82;
  --danger-wash: #3a2720;
  --success-text: #a9d097;
  --shadow-float: 0 8px 24px rgb(0 0 0 / 0.35);
}

body {
  margin: 0;
  background: var(--canvas);
  color: var(--ink);
  font: 400 1rem/1.55 var(--font);
  font-variant-numeric: tabular-nums;
  font-synthesis-weight: none;
  -webkit-font-smoothing: antialiased;
}

::selection { background: var(--highlight); color: var(--ink); }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }

.card { background: var(--slab); border-radius: var(--radius-lg); padding: 24px; }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 48px; padding: 0 20px; border: 0; border-radius: var(--radius-pill);
  background: var(--slab); color: var(--ink); font: 500 1rem var(--font);
  cursor: pointer; transition: background-color 200ms var(--ease), scale 100ms var(--ease);
}
.btn:hover { background: var(--slab-sunken); }
.btn:active { scale: 0.97; }
.card .btn { background: var(--slab-sunken); }
.card .btn:hover { background: var(--slab-deep); }
.btn-primary, .card .btn-primary { background: var(--ink); color: var(--on-ink); }
.btn-primary:hover, .card .btn-primary:hover { background: var(--ink-hover); }

.chip {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px;
  border-radius: var(--radius-pill); background: var(--slab-sunken);
  font-size: 0.875rem; font-weight: 500;
}

.empty {
  border: 1.5px dashed var(--ink-faint); border-radius: var(--radius-lg);
  padding: 24px; color: var(--ink-muted);
}

.nav { display: flex; gap: 2px; padding: 4px; border-radius: var(--radius-pill); background: var(--slab); }
.nav a { padding: 0 16px; min-height: 40px; display: inline-flex; align-items: center;
  border-radius: var(--radius-pill); color: var(--ink); text-decoration: none; font-size: 0.875rem; }
.nav a:hover { background: var(--slab-sunken); }
.nav a[aria-current='page'] { background: var(--ink); color: var(--on-ink); font-weight: 500; }
```

## 12. Do and don't

| Do | Don't |
|---|---|
| Cream slabs on a flat tan canvas | Gradients, glass, blur, textures |
| One solid-ink element per region | Several black buttons competing |
| Pills for actions, 22px corners for containers | Sharp corners or tiny 2–4px radii |
| Space to separate items | Borders on cards, divider lines between rows |
| Size and colour for hierarchy | Bold weights, ALL CAPS, letter-spaced labels |
| Huge flush-left headings | Eyebrow labels, centred heroes, taglines |
| Status colour plus a word | Colour-only meaning, a brand accent colour |
| Line icons in ink | Coloured, filled or emoji icons |
| Dashed outline for empty states | Illustrations for empty states |
| Soft shadow only on floating things | Shadows on cards, or hard offset shadows |

## 13. Check before you finish

Look at the rendered result on desktop and on a 375px-wide phone, in both light and dark mode. Confirm each of these:

- [ ] The page background is the flat canvas, and content sits on slabs.
- [ ] Every region has exactly one solid-ink element.
- [ ] The gold highlight appears only on ink, in at most one or two places.
- [ ] Only weights 400 and 500 are used, there's no uppercase text, and there are no eyebrow labels.
- [ ] Every corner is rounded: pills for actions, circles for things, 22px for containers.
- [ ] No borders on cards, no dividers, and shadows only on floating elements.
- [ ] Every list item follows the same two-line pattern with `·` separators.
- [ ] Empty states use dashed outlines.
- [ ] Buttons inside cards are sunken and stay visible against the card.
- [ ] The phone has a floating pill nav whose active item is an ink pill with its label.
- [ ] Contrast passes, tap targets are at least 44px, and keyboard focus is visible.
- [ ] Nothing overflows horizontally at 360px wide.
