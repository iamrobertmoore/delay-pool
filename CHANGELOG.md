# Changelog

## Unreleased
- Rail resolver: Darwin client, settlement rule (late at threshold, cancelled counts as late), market naming, evidence memo.
- Job (`runTick`): settles arrived trains, sweeps each pool and writes its result on-chain, opens markets for the next commuter trains from the live board.
- Board app: departure board with a price per train, live running status, one-tap cover quoted by simulation, automatic payout for the in-browser wallet, Solflare support, pool ledger read from chain.
- Server pays all network fees and token-account rent; new wallets get devnet play money.
- Live on Vercel; scheduled job via GitHub Actions with a daily Vercel cron fallback.
