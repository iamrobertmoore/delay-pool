---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: []
---

# Surface: the board (app home, `/`)

Mode: Operate. Audience: a Whitstable line commuter on a phone on the platform; judges opening it any time 8 to 15 Dec. Task: see today's trains with a price each, pick one, buy cover in one tap, see it settle and pay. Proof: live Darwin times, on-chain settlement with evidence memo and transaction link.

## Direction contract
THESIS: The printed departures poster on the station wall is the market: each line is a train with its price, and a train that ran late gets a red rubber stamp, LATE: PAID, struck over its price. Refuses the trading dashboard (charts, order tickets) and the glowing-terminal look.
OWN-WORLD: UK station departures poster. Signal yellow ground #ffd200 across the whole page, black ink #111 for type and rules (3px under headings, 2px column header rule, 1px row rules), warm dark olive #3d3500 for secondary lines, departed lines faded olive. Archivo, one family, heavy 800 for times, destinations, prices and headings, 500 for body. The buy panel is a pale paper slip #fff8d6 with a 2px ink border. Selected line inverts to black with yellow type. Red #c8102e only for the PAID stamp and errors.
STORY: The commuter reads the poster like the one on the platform, sees "20¢ pays $1" beside their train, buys in one tap, and later sees the stamp land on that line with the arrival time and a link to the settlement.
FIRST VIEWPORT: Brand and wallet over a 3px rule; "Departures" at poster scale with the UK clock beside it; route line and direction tabs; the departures table (time, destination with status line, cover price) filling the screen; the paper slip for the selected train with amount picker and the black "Cover for $X, pays $Y" button directly under it on mobile, beside it on desktop.
FORM: pinned. Direction B of two shown to the founder, chosen by him on 6 Dec over the dot-matrix display. seed: none (pinned) "a station departure board with a price beside each train; one row flips to 'Late: paid'".
Signature move: on load, the latest late train shows DUE, then the red LATE: PAID stamp lands on its price (scale-down with a slight rotation, ease-out), once.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict and a DESIGN.md that replaces the dot-matrix one.
