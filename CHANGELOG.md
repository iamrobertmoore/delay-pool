# Changelog

## Unreleased
- Phone test with commuters: each direction lists the hours still to come with the time cover opens for them (four hours before departure, one train an hour); the board shows only today's trains in the chosen direction, so yesterday's payout no longer sits in the homebound list; tapping a train on a phone scrolls its details into view; the header reads "Demo balance" (38/38 tests).
- Review round 2 fixes: the job refills the operator's devnet play money from the pm-AMM faucet when it runs low (an opening failed at $18 left); the slip shows the price each train opened at beside the late record; README adds a cost row, frames the product as a top-up for the 5 to 14 minutes Delay Repay leaves unpaid, cites the pm-AMM paper, and narrows the reach claim to what has run (34/34 tests).
- Solana Action (Blink) for cover: `/api/actions/cover` and `/actions.json`. One signature from any devnet wallet, play money included when the wallet has none; smoke-tested end to end against production. README GIF, frame 0 the stamped board (34/34 tests).
- Review round 1 fixes: LATE: PAID is stamped only where someone held cover, read from the pool's own result memo; trains where nobody bought say so. Cover closes early once live data forecasts a delay of 2 minutes or more, on the board and in the buy endpoint. Opening prices come from the measured late rate per direction instead of a placeholder, and the slip shows that record. README gains a trust model, why a pm-AMM, and test-wallet wording (34/34 tests).
- Design pass: deeper stamp red for contrast, stamp overhangs its row with a rubber-stamp ink texture, pool totals move into the ledger's footer, red kept for the stamp and errors only.
- Design B, the departures poster: signal yellow, black ink, Archivo throughout; a train that ran late gets a red LATE: PAID stamp over its price, and on load the latest one lands its stamp. Earlier settled trains fold away, a buy bar follows the thumb on phones, yesterday's trains read as a list, and the pool ledger is cached at the edge (32/32 tests).
- Cover spreads across the day: one train each way per departure hour, weekday windows widened to 05:30 to 10:00 and 16:00 to 21:00, up to 20 markets a day (32/32 tests).
- Market register: every market is announced in a memo the operator signs, so the board and the job list markets with one signature scan instead of the program scan public RPCs throttle. Settlement evidence and pool results come from the same scan. `pnpm register` backfills (29/29 tests).
- RPC failover: server reads and writes move between two public devnet endpoints when one rate-limits, so the board and the job stay up (27/27 tests).
- When no train is open (overnight, between peaks), the buy panel shows the latest settled train with its on-chain record and says when cover opens next.
- Board holds up under load: one shared chain read per instance, a 10-second edge cache, and the last good board kept on screen if the public devnet RPC rate-limits a refresh.
- Job keeps a SOL reserve: below 0.06 SOL it stops opening new markets, so trains already covered still settle and pay out.
- First live settlement: the 15:27 Whitstable to Victoria on 5 December arrived 13m35s late and was settled 59 seconds after arrival; cover paid automatically.
- Rail resolver: Darwin client, settlement rule (late at threshold, cancelled counts as late), market naming, evidence memo.
- Job (`runTick`): settles arrived trains, sweeps each pool and writes its result on-chain, opens markets for the next commuter trains from the live board.
- Board app: departure board with a price per train, live running status, one-tap cover quoted by simulation, automatic payout for the in-browser wallet, Solflare support, pool ledger read from chain.
- Server pays all network fees and token-account rent; new wallets get devnet play money.
- Live on Vercel; scheduled job via GitHub Actions with a daily Vercel cron fallback.
- Markets open across both directions in departure order, so the daily cap is shared.
- Design review round 1: the latest settled train stays pinned at the top of the board and replays its flip to PAID on load; a message line under the board says what happened; the button states the payout before you tap; new wallets see their play money arrive within seconds; desktop puts the buy panel beside a larger board.
