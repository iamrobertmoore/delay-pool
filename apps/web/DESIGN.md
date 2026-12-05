---
name: Delay Pool
description: Cover on your train, priced on a station departure board in amber dot-matrix.
colors:
  ground: "#0a0a09"
  panel: "#141311"
  panel-raised: "#1b1a17"
  rule: "#2a2722"
  amber: "#ffb21a"
  amber-dim: "#b07f16"
  on-amber: "#1a1300"
  paid-green: "#7dff6a"
  ink: "#f3efe6"
  muted: "#b4ab98"
  danger: "#ff7a5c"
typography:
  display:
    fontFamily: "Doto, ui-monospace, monospace"
    fontSize: "22px"
    fontWeight: 900
    lineHeight: 1.15
    letterSpacing: "0.02em"
  headline:
    fontFamily: "Doto, ui-monospace, monospace"
    fontSize: "22px"
    fontWeight: 900
    lineHeight: 1
    fontFeature: "tnum"
  title:
    fontFamily: "Doto, ui-monospace, monospace"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.05
  board-label:
    fontFamily: "Doto, ui-monospace, monospace"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1
  panel-title:
    fontFamily: "Atkinson, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Atkinson, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  body-small:
    fontFamily: "Atkinson, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Atkinson, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "22px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.on-amber}"
    rounded: "{rounded.md}"
    padding: "14px"
  button-primary-waiting:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.amber}"
    rounded: "{rounded.md}"
    padding: "14px"
  segment:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "7px 0"
  segment-selected:
    backgroundColor: "transparent"
    textColor: "{colors.amber}"
    rounded: "{rounded.sm}"
  amount-option:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 0"
  amount-option-selected:
    backgroundColor: "transparent"
    textColor: "{colors.amber}"
    rounded: "{rounded.md}"
  board:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.lg}"
    padding: "12px 12px 4px"
  board-row:
    backgroundColor: "transparent"
    textColor: "{colors.amber}"
    typography: "{typography.headline}"
    padding: "12px 6px"
  board-row-settled:
    textColor: "{colors.amber-dim}"
  board-row-late:
    textColor: "{colors.paid-green}"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "14px"
---

# Design System: Delay Pool

## Overview

**Creative North Star: "The Platform Display"**

The interface is a UK station departure board, and the board is the market. Every train is a row of lit amber dots on a near-black housing: scheduled time on the left, destination in the middle, the price of cover on the right. When a train settles late, its row turns LED green and the price re-types itself, character by character, into PAID. Nothing in the app reaches for the trading-terminal vocabulary of charts, candles and order tickets; prices are read the way a commuter reads a departure time.

Two voices share the screen and never swap jobs. The dot-matrix face (Doto) is the board itself: times, destinations, prices, the station header, the clock, the scrolling message line and the few section headings that read like board captions. Everything a person reads as instructions, explanation or control text is set in Atkinson Hyperlegible Next, warm off-white on the dark ground, chosen for reading on a phone on a platform in poor light. The density is that of a real board: five or so rows, generous row height, one selected row at a time.

The world is dark only (`color-scheme: dark`). Depth is the housing and its faint field of unlit dots, not stacked cards. Motion is the board's own: a line redraws, a message scrolls, a settled row warms to green.

**Key Characteristics:**
- Amber dot-matrix on near-black, with LED green reserved for "late, paid".
- Doto for everything the board displays; Atkinson Hyperlegible Next for everything a person reads or presses.
- Tabular figures for every time, price and amount.
- Status is always spelled out (PAID, ON TIME, closed) as well as coloured.
- One signature motion: the left-to-right re-type of a board line.
- Mobile first in a 440px column; at 960px the board takes the room and the buy panel sits beside it.

## Colors

A one-accent palette of lit amber on warm near-black, with a single second light colour that means only one thing: this train ran late and cover paid out.

### Primary
- **Platform Amber** (`amber`): the lit LED colour. Every board glyph (time, destination, price, station header, clock, ticker), the brand wordmark, LED section headings, the primary button fill, selected outlines on rows, segments and amount options, links and the focus ring.
- **Dimmed Amber** (`amber-dim`): a lit dot at lower drive. Rows that have departed or settled on time, so the live and open trains read brightest.
- **Ink on Amber** (`on-amber`): text on an amber fill (the primary button, text selection). Never used as a surface.

### Secondary
- **Paid Green** (`paid-green`): the "late, paid" LED. Used for a settled-late row and its ticker message, success notes, and positive pool results in the ledger. It carries a faint scanline texture and glow on the board.

### Tertiary
- **Signal Red** (`danger`): error text and negative pool results only. Never a fill.

### Neutral
- **Station Night** (`ground`): page background and browser theme colour.
- **Board Housing** (`panel`): the board, the buy panel, fact cells.
- **Raised Housing** (`panel-raised`): the waiting state of the primary button.
- **Housing Seam** (`rule`): every 1px border and row divider, tab and amount outlines, the 1px gaps of the fact grid, scrollbar thumb.
- **Warm Paper** (`ink`): primary reading text, panel titles, emphasised figures inside muted copy.
- **Concourse Grey** (`muted`): secondary text, status lines under destinations, captions, unselected segment labels, legal lines.

### Named Rules
**The Green Means Paid Rule.** Paid Green appears only for an outcome in the commuter's favour: a train that ran late and paid out, a payment that landed, a pool result above zero. It is never decoration, never a hover, never a generic "success" for unrelated actions.

**The Lit Dot Rule.** Amber is light, not paint. It colours glyphs, outlines and the one primary button; it is never a large background field, and there is one amber-filled button per view.

## Typography

**Display Font:** Doto (with ui-monospace, monospace), self-hosted variable 100 to 900.
**Body Font:** Atkinson Hyperlegible Next (CSS family `Atkinson`, with system-ui, sans-serif), self-hosted variable 200 to 800.

**Character:** a dot-matrix face that renders the board exactly as a platform display draws it, paired with a hyperlegible humanist sans that does all the explaining. The pairing is a division of labour: one is the machine, the other is the person at your shoulder.

### Hierarchy
- **Display** (Doto 900, 22px, 1.15, 0.02em): the DELAY POOL wordmark (1 line-height, 28px at desktop) and uppercase LED section headings such as HOW IT WORKS and THE POOL.
- **Headline** (Doto 900, 22px, 1, tabular): train time and price on each board row; 30px at desktop. Fact values use the same face at 20px/1.2.
- **Title** (Doto 700, 18px, 1.05): destination on each board row; 24px at desktop.
- **Board label** (Doto 700, 15px, 1): station header and clock (18px at desktop), and the scrolling message line.
- **Panel title** (Atkinson 700, 17px, 1.3): the selected train in the buy panel, panel headings.
- **Body** (Atkinson 400, 16px, 1.45): base reading text; explanatory copy runs at 14px with a 62ch measure.
- **Label** (Atkinson 400, 12.5px, 1.3): the status line under a destination (13.5px at desktop); 11 to 13px for price captions, notes, legal and attribution lines, fact captions and ledger headers.

Buttons use Atkinson 700: 17px on the primary button, 13px on segments, inherited size on amount options.

### Named Rules
**The Two Voices Rule.** If the board would show it, it is Doto; if a person needs to read, understand or press it, it is Atkinson. Doto never sets a sentence of explanation (the board's own scrolling message line is the one sentence it carries), and Atkinson never sets a time or price on the board.

**The Tabular Rule.** Every time, price, balance and amount uses tabular figures (`font-variant-numeric: tabular-nums`), so columns of trains and ledger rows align digit for digit.

## Layout

A single centred column, 440px wide, with 18px top, 16px side and 40px bottom padding on phones. Order is fixed: brand and wallet balance on one line, then the board, then the buy panel for the selected train, then explanation, the pool ledger and legal lines.

At 960px and above (the one breakpoint) the shell widens to 1120px with 28px 32px 56px padding and becomes a two-column grid: the board in a flexible column, the buy panel in a 380px side column that is sticky 20px from the top, with explanation and the ledger flowing under the board. The row grid widens from 64px to 92px for the time column, and board type steps up as listed under Typography.

The board row is a three-column grid (time, destination, price) with a 10px gap and 12px vertical padding (16px at desktop). Spacing elsewhere sits on a loose rhythm of 6, 10, 14, 22 and 28px: 6px separating segments and as the row's inset, 10px inside the board header and notes, 14px for panel padding and the gap separating stacked panels, 22px to 26px before explanatory sections, 28px as the desktop column gap.

## Elevation & Depth

Depth is the housing, not a stack of floating cards. The board is the only element that casts a shadow: a soft ambient drop that lifts the display off the station-night ground. Its surface carries a faint dot field (amber at 4.5% opacity, on a 4px grid) so the lit characters sit on unlit dots, as on a real display. Panels, fact cells and the ledger are flat, separated by 1px seams.

### Shadow Vocabulary
- **Board housing** (`box-shadow: 0 12px 32px rgba(0,0,0,.45)`): the board only.
- **Open glow** (`text-shadow: 0 0 6px rgba(255,178,26,.25)`): amber glyphs on rows still open for cover.
- **Paid glow** (`text-shadow: 0 0 6px rgba(125,255,106,.35)`): green glyphs on a row that settled late.

### Named Rules
**The One Housing Rule.** Only the board is lifted. Every other surface is flat on the ground with a 1px seam.

## Shapes

Gently rounded housings, crisp interiors. Containers (the board, panels, the fact grid) use 10px corners; buttons and the amount picker use 8px; segments and the selected-row outline use 6px. Board rows themselves are square-cornered and divided by 1px seams; only the selected row gains a 6px rounded amber outline, inset by 2px so it sits inside the row. Borders are always 1px solid, in the seam colour at rest and amber when selected.

## Components

### Buttons
Plain, high-contrast, one per job.
- **Shape:** gently rounded (8px).
- **Primary:** full-width amber fill with ink-on-amber text, Atkinson 700 at 17px, 14px padding. Its label states the deal: "Cover for $1.00, pays $4.90".
- **Waiting:** while play money is arriving the button stays enabled-looking at full opacity on the raised housing with an amber 1px outline and amber text, and a progress cursor.
- **Disabled:** 55% opacity, not-allowed cursor.
- **Focus:** the global ring, 2px solid amber with 2px offset, on every interactive element.
- **Text link button:** an inline amber underlined control (3px underline offset) for low-stakes actions inside a sentence.

### Segmented controls (direction tabs and amount picker)
- **Style:** equal-width options in a row with a 6px gap (8px for amounts), transparent fill, 1px seam outline. Direction tabs are 13px Atkinson 700 in muted grey; amount options are ink, tabular.
- **Selected:** the outline and label turn amber; no fill. State is exposed with `aria-pressed`.

### Cards / Containers
- **Corner Style:** 10px.
- **Background:** board housing.
- **Shadow Strategy:** flat (see the One Housing Rule).
- **Border:** 1px seam.
- **Internal Padding:** 14px.
- **Fact grid:** a two-column definition list whose cells are separated by 1px seam gaps; caption in 12px muted Atkinson over a Doto 900 20px amber value.

### Pool ledger
A plain table: 13.5px tabular Atkinson, 12px muted headers, 1px seam row rules, numeric columns right-aligned. Positive results are Paid Green, negative results Signal Red, and each train links to its on-chain record.

### The Departure Board (signature component)
The housing with its dot field holds: a header line (station name left, UK clock right, Doto 700 amber), the direction tabs, then the rows. Each row is a full-width button: time, destination over an Atkinson status line, price over a small caption ("pays $1").
- **Open:** bright amber with a faint amber glow.
- **Closed or settled on time:** dimmed amber; the price reads "--" or "ON TIME" with caption "closed" or "pool kept".
- **Settled late:** Paid Green glyphs with glow and a faint horizontal scanline texture (1px lines every 4px at 5% green); the price reads PAID.
- **Selected:** 2px amber outline, 6px radius, inset 2px.
- **Your cover:** the status line switches to warm paper and states what your cover pays.
- **Message line:** under the rows, a Doto line scrolls the latest settlement right to left over 16 seconds, green when the train ran late. With reduced motion it wraps and stands still.
- **Attribution:** the National Rail line and the unofficial notice sit inside the housing under a 1px seam, at 11px muted.

### LED re-type (signature motion)
When a value on the board changes, the line redraws from left to right: each character cycles through random dot-matrix glyphs (A to Z, 0 to 9, $) and settles in turn, 70ms per character, spaces held. On load, the most recent late train replays its settlement: the row shows DUE / arriving in amber for 1.4 seconds, then re-types to PAID as its colour eases to green over 0.5s (`cubic-bezier(.16,1,.3,1)`). The full value is always in the accessible name; the cycling glyphs are hidden from assistive technology. With reduced motion, values swap instantly and the replay is skipped.

## Do's and Don'ts

### Do:
- **Do** put every time, destination and price that belongs to a train in Doto amber, with tabular figures.
- **Do** spell out every state in words on the row (PAID, ON TIME, closed, pays $1) as well as in colour.
- **Do** reserve Paid Green for a late train that paid out and for money that reached the commuter or the pool.
- **Do** change board values with the left-to-right re-type, and honour reduced motion by swapping instantly.
- **Do** keep the National Rail attribution and the unofficial notice inside the board housing, and the devnet notice beside the buy panel.
- **Do** keep one amber-filled primary button per view, labelled with what it costs and what it pays.

### Don't:
- **Don't** set explanatory sentences, notes or button labels in Doto; the dot face is for what the board displays and for short board-style captions.
- **Don't** add charts, candlesticks, order books or trading-terminal panels; the board row is the market.
- **Don't** fill large areas with amber or green; they are light sources on a dark housing.
- **Don't** add shadows to panels or controls; only the board housing is lifted.
- **Don't** introduce a light theme; the display is dark by nature.
