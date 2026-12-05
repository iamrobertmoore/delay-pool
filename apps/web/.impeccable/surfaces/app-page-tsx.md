---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: []
---

# Surface: the board (app home, `/`)

Mode: Operate. Audience: a Whitstable line commuter on a phone on the platform; judges opening it any time 8 to 15 Dec. Task: see today's trains with a price each, pick one, buy cover in one tap, see it settle and pay. Proof: live Darwin times, on-chain settlement with evidence memo and transaction link.

## Direction contract
THESIS: The departure board itself is the market: each row is a train with its price, and a settled row flips in place to "PAID". Refuses the category default of a trading dashboard with charts and order tickets.
OWN-WORLD: UK platform dot-matrix display. Near-black ground #0a0a09, panel #141311, amber LED #ffb21a for times, destinations and prices in Doto; settled-and-paid rows in LED green #7dff6a with faint scanlines; departed rows dim amber. Body and controls in Atkinson Hyperlegible Next, warm off-white. Standard buttons and segmented amount picker.
STORY: The commuter sees today's trains and prices, understands "20 cents pays $1 if 5 minutes late", buys in one tap, and later watches the row flip to PAID with the arrival time and a link to the settlement.
FIRST VIEWPORT: Brand and wallet balance on one line; the board panel filling most of the screen (station header with clock, five rows: time, destination with status line, price); below it the buy panel for the selected train with amount picker and the primary "Cover for $X, pays $Y" button; the Delay Repay comparison line under the button.
FORM: pinned by the brief ("a station departure board with a price beside each train, and one train flipping to Late: paid"), first of two renditions presented to the founder. seed: none (pinned) "a station departure board with a price beside each train; one row flips to 'Late: paid'".
Signature move: a settled row re-types character by character, dot-matrix style, into PAID.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
