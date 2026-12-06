---
name: Delay Pool
description: Cover on your train, priced on a printed yellow departures poster, with a red stamp for every train that ran late.
colors:
  signal-yellow: "#ffd200"
  ink: "#111111"
  olive-ink: "#3d3500"
  faded-olive: "#5c5000"
  rule: "#1a1a1a"
  paper: "#fff8d6"
  paper-ink: "#2b2b2b"
  stamp-red: "#a30d25"
  on-ink: "#ffd200"
  on-ink-dim: "#e6c400"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "64px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  board-figure:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  destination:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "25px"
    fontWeight: 700
    lineHeight: 1.1
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.45
  caption:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 500
    lineHeight: 1.3
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.06em"
  stamp:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "0.05em"
rounded:
  none: "0px"
  badge: "3px"
  stamp: "4px"
  slip: "6px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "34px"
  gutter: "40px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.title}"
    rounded: "{rounded.slip}"
    padding: "15px 14px"
  button-amount:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.slip}"
    padding: "10px 0"
  button-amount-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.slip}"
    padding: "10px 0"
  tab:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.slip}"
    padding: "9px 0"
  tab-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  departure-row:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "16px 10px"
  departure-row-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  paper-slip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.slip}"
    padding: "15px"
  late-paid-stamp:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.stamp-red}"
    typography: "{typography.stamp}"
    rounded: "{rounded.stamp}"
    padding: "5px 8px 4px"
---

# Design System: Delay Pool

## Overview

**Creative North Star: "The Platform Poster"**

The whole app is the printed departures poster pinned to a station wall: signal yellow from edge to edge, black ink for type and rules, one family set heavy. Each line is a train, and the number at the end of the line is the price of cover on it. A train that ran late gets a red rubber stamp, LATE: PAID, pressed over its price. The poster is the market; there are no charts, candles or order tickets, and nothing glows.

Everything is printed matter. Hierarchy comes from weight, size and ruled lines, not from boxes or colour fields. The only object that sits on top of the poster is a pale paper slip: the place where you buy cover and where every message about your cover appears. Density is a real timetable's: a handful of lines, big figures, generous row height, one selected train at a time.

The world is light only (`color-scheme: light`, theme colour signal yellow). Motion is rare and physical: the stamp is pressed down once, a selected line inverts, the buy bar slides up from the bottom of a phone.

**Key Characteristics:**
- Signal yellow ground across the whole page, black ink, one red.
- One typeface, Archivo, at 800 for every figure, destination and heading, 500 for reading text.
- Ruled, not boxed: a 3px rule under headings, 2px under column heads, 1px between rows.
- The selected train inverts to black with yellow type.
- The paper slip is the only raised surface.
- Every time, price and amount sits on tabular figures.

## Colors

A two-ink print job (yellow stock, black ink) with a single red stamp ink held back for payouts, losses and errors.

### Primary
- **Signal Yellow** (signal-yellow): the ground of the entire page, the scrollbar track, the phone buy bar and the fill behind the stamp so it reads as ink on paper. Also the type colour on inverted (black) surfaces, where it is named on-ink.

### Secondary
- **Stamp Red** (stamp-red): the LATE: PAID stamp, the PAID badge on the notice line and the "you were paid" message, the "Late, paid" entry in yesterday's list, pool losses in the ledger and facts, and error text. Nothing else.

### Neutral
- **Ink** (ink): all primary type, every rule above 1px, the selected train's fill, the primary button, selected tabs and amounts, focus rings and text selection.
- **Olive Ink** (olive-ink): secondary lines on yellow: route line, status lines under destinations, "pays $1", explanatory paragraphs, legal lines. A warm dark that reads as the same ink printed thinner.
- **Faded Olive** (faded-olive): departed and on-time lines, which recede but stay readable.
- **Rule** (rule): the 1px hairline between rows, list items and fact cells.
- **Paper** (paper): the slip. Never used as a section or card background elsewhere.
- **Paper Ink** (paper-ink): reading text on the slip.
- **On-Ink Dim** (on-ink-dim): secondary lines inside the inverted selected row.

### Named Rules
**The One Red Rule.** Red means a late train paid out, the pool lost money, or something failed. It never decorates, never marks a button, never fills a surface. If a new use of red does not fit one of those three meanings, it is the wrong colour.

**The Words Beside Colour Rule.** No state is carried by colour alone. Red always arrives with words (LATE: PAID, PAID, "Late, paid", an error sentence) or a signed figure (a minus sign on a loss); faded lines still say "Departed", "Arrived 10:07, on time" or "ON TIME".

**The Contrast Floor.** Black on yellow and olive on yellow both clear 8:1; faded olive clears 5.5:1. Red on yellow measures about 4:1, which passes only for large text; red on the paper slip measures about 5.5:1. Keep small red text heavy (800) and on the slip where the layout allows.

## Typography

**Display Font:** Archivo (with system-ui, sans-serif), self-hosted, variable weight
**Body Font:** Archivo (same family)

**Character:** A grotesque set heavy and tight, the way a printed timetable shouts its times and destinations, then drops to a plain 500 for the reading lines underneath. One family, two working weights; weight does the job other systems give to colour.

### Hierarchy
- **Display** (800, 38px phone / 64px desktop, line-height 1, tracking -0.03em to -0.035em): "Departures" and the 404 page title only. The UK clock beside it is the same weight at 26px / 40px.
- **Headline** (800, 24px, line-height 1.1, tracking -0.02em): section heads below the poster ("Yesterday", "How it works", "The pool"), each sitting on a 3px ink rule. The brand name uses the same treatment at 24px / 28px.
- **Board figure** (800, 25px time and 23px price on phone, 34px both on desktop, tracking -0.02em, tabular): the departure time and cover price on every line, and the 24px figures in the pool facts.
- **Destination** (700, 18px phone / 25px desktop, line-height 1.1): the station name on each line.
- **Title** (800, 19px, line-height 1.2): the paper slip's heading. The primary button uses 800 at 17px.
- **Body** (500, 16px, line-height 1.45; 15px below the poster, 14.5px on the slip): reading text, capped at 64ch.
- **Caption** (500, 12.5px phone / 14px desktop, line-height 1.3): status lines under destinations, "pays $1" under prices.
- **Label** (800, 11px, tracking 0.06em, uppercase): column heads of the departures table and the pool ledger only.
- **Stamp** (800, 14px phone / 17px desktop, tracking 0.05em, uppercase): the LATE: PAID stamp.

### Named Rules
**The Tabular Rule.** Every time, price, amount and ledger figure uses tabular figures (`font-variant-numeric: tabular-nums`), so columns of times and cents line up like print.

**The Heavy Figures Rule.** If it is a time, a destination, a price or a heading, it is 700 or 800. If it explains, it is 500. There is no light or thin weight in the system.

## Layout

Phone first. On a phone the page is a single 460px-max column with 16px side margins and 96px of bottom room for the buy bar: brand and wallet over a 3px rule, the poster, then the paper slip directly under the trains, then the sections below. The departures table is a three-column grid (time 70px, destination flexible, price right-aligned) with 10px gaps; each line is a full-width button with 13px vertical padding that bleeds 6px past the column so the inverted selection reaches the edges.

At 960px and up the shell widens to 1140px with 30px / 36px padding and becomes a two-column grid: the poster takes the wall (flexible) and the paper slip sits beside it in a 380px column with a 40px gutter, sticky 24px from the top. The time column widens to 104px, gaps to 16px, line padding to 16px with a 10px bleed. The phone buy bar is hidden at this width.

Vertical rhythm is set by rules rather than boxes: 34px between sections below the poster, 12px to 14px between a heading and what follows, 9px to 13px of padding inside every ruled line.

**The Thumb Rule.** On a phone, while an open train is selected and the slip is off screen, a fixed bar at the bottom (yellow, 3px ink rule on top, safe-area padding) carries the same buy button. It disappears once the slip scrolls into view.

## Elevation & Depth

Flat. There are no shadows anywhere. Depth is a change of stock: the paper slip, a paler sheet with a 2px ink border, laid on the yellow. Inversion (black fill, yellow type) marks selection, not elevation. The phone buy bar is fixed but stays yellow and is separated by a rule, so it reads as part of the poster.

**The One Sheet Rule.** The paper slip is the only raised surface. Do not add cards, panels or tinted sections; group with rules and headings instead.

## Shapes

Square print with softened tools. Rows, rules, tables and the page itself are square-cornered. Things you press are gently rounded at 6px: the paper slip, the primary button, the amount buttons and the direction tabs (a single 2px-bordered segmented strip with 2px internal dividers). The stamp and badges are small rubber-stamp shapes: 3px or 2px red borders, 4px and 3px corners, rotated a few degrees (-6deg for the stamp, -4deg for the inline PAID mark).

Borders are ink and come in three weights only: 3px (section and page rules, the stamp), 2px (column heads, the slip, tabs, amount buttons, badges), 1px (between lines).

## Components

### Buttons
- **Shape:** gently rounded (6px).
- **Primary:** black fill, signal yellow type, 800 at 17px, full width of the slip, 15px by 14px padding. Its label always states the deal in figures: "Cover for $1.00, pays $4.30".
- **Press:** moves down 1px on press (0.15s, ease-out). Disabled drops to half opacity with a not-allowed cursor.
- **Waiting:** while play money is being added, the button turns transparent with a 2px dashed ink border and ink type, and says what is happening.
- **Amount buttons:** three equal 2px-bordered buttons on the slip; hover washes in 7% ink; the chosen amount inverts to black with yellow type.
- **Text actions:** links and link-style buttons are ink, 700, underlined 2px with a 3px offset; hover thickens the underline to 3px.

### Direction Tabs
- A segmented strip of two buttons inside one 2px ink border (6px corners), max 420px wide on desktop. The active direction inverts to black with yellow type. Labels are plain words: "To London", "Home to Whitstable".

### Departure Row (signature component)
- A full-width button: time, destination with a status line beneath, price with "pays $1" beneath.
- **Open:** ink type, price in cents.
- **Departed or on time:** time and destination fade to faded olive; the price reads "closed" or "ON TIME / pool kept".
- **Selected:** the line inverts to black with signal yellow type and on-ink-dim captions, with a 0.25s colour transition. Hover on an unselected line is a 6% ink wash.
- **Your cover:** the status line switches to "Your cover pays $X" in ink at 800.
- **Yesterday's lines** carry a small 800 "YDAY" tag under the time.

### LATE: PAID Stamp (signature component)
- Red 3px border, 4px corners, red uppercase 800 type, a 90% yellow fill so the rule beneath does not show through, rotated -6deg, struck over the price of a train that ran late. When you were paid it adds a second line, "you $X".
- **The Stamp Lands Once Rule.** On load, the latest late train first shows "DUE / arriving" in its price cell for 1.2s, then the stamp is pressed down: from 1.9x scale and -14deg to a 0.97 squash, settling at -6deg, over 0.45s on an ease-out curve. It happens once per load, on that one train. With reduced motion requested, the DUE step is skipped and the stamp is simply there.

### Notice Line
- A single sentence under the departures, closed by a 3px ink rule, led by a small bordered badge: red "PAID" when the latest settled train ran late, ink "ON TIME" when it did not.

### Paper Slip (signature component)
- Paper fill, 2px ink border, 6px corners, 15px padding, 19px 800 heading naming the train ("12:27 Whitstable to Victoria, due 13:47").
- Holds the terms in plain sentences with the key figures in 800 ink, the amount picker, the primary button, live status, and every result message: success in ink 800 led by a small rotated stamp mark (red "PAID" for a payout, ink "COVERED" for a purchase), errors in red 700, each followed by a link to the transaction.

### Ruled Lists and Ledger
- Yesterday's trains, the pool facts and the pool ledger share one treatment: a 2px or 3px ink rule on top, 1px rules between entries, figures in 800 tabular, right-aligned money columns. The facts are a two-column definition grid with a 1px rule between cells. Losses are red and carry a minus sign; gains are ink at 800.

### Navigation
- There is none beyond the brand line: brand name left, wallet balance right (balance in 800 tabular), over a 3px ink rule. The footer line under the poster credits National Rail Enquiries in 11.5px olive.

## Do's and Don'ts

### Do:
- **Do** keep the whole page on signal yellow and set every heading, time, destination and price in Archivo 800.
- **Do** separate content with ink rules in the three weights (3px, 2px, 1px), not with boxes or tints.
- **Do** invert to black with yellow type to show the one thing that is selected (a train, a tab, an amount).
- **Do** spell every state in words beside any colour change: "LATE: PAID", "ON TIME", "Departed", "Arrived 10:07, late".
- **Do** use tabular figures for every time, price, amount and ledger value.
- **Do** put purchase controls and every message about a person's cover on the paper slip.
- **Do** honour `prefers-reduced-motion`: all animation and transition is switched off, and the stamp is shown already landed.

### Don't:
- **Don't** use red for anything except a late train paid out, a pool loss, or an error.
- **Don't** add shadows, cards, gradients or a second raised surface; the paper slip is the only one.
- **Don't** introduce a second typeface or a light weight; Archivo at 500, 700 and 800 is the whole range.
- **Don't** bring in trading vocabulary: no charts, candlesticks, order books or glowing terminal styling.
- **Don't** animate the stamp more than once per load or on more than one train.
- **Don't** set prices or times in proportional figures.
