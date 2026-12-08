# Delay Pool

![A yellow departures board with a price beside each train; yesterday's 16:20 from St Pancras carries a red LATE: PAID stamp, and picking a train and an amount shows what the cover pays](docs/demo.gif)

Your train runs 5 minutes late, and your payout is ready on Solana minutes after it arrives. No claim form. Any train in Great Britain. Cover costs 20 to 40¢ for each $1 it pays.

**Live demo:** https://delay-pool.vercel.app (Solana devnet, play money; open it on a phone: no wallet, SOL or sign-up needed)

**Video (2:29):** https://www.youtube.com/watch?v=znOGw0IjebQ

Delay Pool sells cover on one named train: "the 07:42 Whitstable to Victoria arrives 5 minutes or more late". Each train is its own yes/no market on the pm-AMM. A settlement job reads the train's actual arrival time from National Rail's Darwin data, to the second, settles the market, and writes that arrival time on-chain in the same transaction. The payout is ready minutes after arrival and the app collects it into the holder's wallet. It runs on the Whitstable line in Kent on a schedule, and anyone can open cover on any other direct train in Great Britain from the board: pick two stations, tap a train, and its market opens there and then. A new route opens at 30¢ per $1 until it has a record of its own.

Devnet demonstration. Not a regulated product and not available as a financial service.

**First live payout, 5 December 2026.** The 15:27 Whitstable to Victoria was due at 16:51 and arrived at 17:04:35, 13 minutes 35 seconds late. The job settled its market at 17:05:34 ([settlement](https://explorer.solana.com/tx/bGg2hss6JZwodFKxbyY5xVALKqHJ4jbCSzMBECbcrFrw78AfTonAYx8Mx6EgeVou8fYtdqC9NujGtVG6Pw9K2Se?cluster=devnet)), 59 seconds after arrival. A test wallet that paid $1 for cover was paid $4.61 ([payout](https://explorer.solana.com/tx/4Q1tvzPcFEZ34C9vrTLj4yoTT139xECRR11se5SNWEgkPWW3fqRyaTTS3KvFFfnFpWzHjDwZrS4HR9awLDiwxbPj?cluster=devnet)). That train's pool put in $50.00 and got back $43.29 ([pool result](https://explorer.solana.com/tx/2G23rajXtQ5sxfzVxZ7MQ6xVmNyudgt4yRHCCbFTpLS5uyeL6VsDk2XLurLBUsdLCzdsj516hVVugbmJP8QZdAcN?cluster=devnet)).

## Judge path (2 minutes)

1. Open https://delay-pool.vercel.app on a phone. You get an in-browser wallet with $10 of devnet play money. It needs no SOL: my server pays every network fee.
2. The board shows today's covered trains with a price each: "26¢ pays $1" means each 26¢ you spend pays $1 if the train is 5 minutes late or cancelled. Each new train opens near the rate trains in its direction have run late on the board (shrunk towards 30% while the record is short, kept between 15% and 60%), and buyers move it from there. The slip shows both the record and the price the train opened at. Cover closes at departure, or earlier once live data forecasts a delay. Tap a train, pick an amount, tap **Cover**. The button shows exactly what you get, quoted by simulating the transaction.
3. Rows that have arrived show the result. Tap one: the panel shows the arrival time and threshold as written on-chain, with a link to the settlement transaction and one to the same train on Realtime Trains, a free public site built on National Rail's data, so you can check the arrival yourself.
4. Under **Cover another train**, type any two stations in Great Britain. The next direct trains appear with a price each; tap one and its market opens there and then, in the same slip.
5. Scroll to **The pool** for the other side: what each train's pool put in, got back and its net result, read from on-chain memos.
6. Prefer your own wallet? "Use Solflare instead" connects Solflare on devnet.
7. Or cover a train from a Blink: the Solana Action at `solana-action:https://delay-pool.vercel.app/api/actions/cover` offers the next open train with $1, $2 and $5 buttons. A wallet with no play money gets its stake in the same transaction, and my key pays the fee, so a brand-new devnet wallet can cover a train in one signature (`apps/web/scripts/action-smoke.mjs` does exactly that against the live site).

Markets open from the live board up to four hours before departure, one train each way per hour in commuter time (weekdays 05:30 to 10:00 to London and 16:00 to 21:00 home; 08:00 to 20:00 at weekends). At night the board may be empty until the first morning trains enter the four-hour window; yesterday's results stay visible.

## Why it is different

Delay Pool is a top-up, not a replacement: Delay Repay pays nothing for the 5 to 14 minutes that make you miss a connection or a meeting, and that is the gap this covers.

| | Delay Repay (train company) | Delay Pool |
|---|---|---|
| Costs | nothing extra: it comes with the ticket | the cover price, 20 to 40¢ per $1 it pays |
| Pays from | [15 minutes late](https://www.southeasternrailway.co.uk/delay-repay) | 5 minutes late, or cancelled |
| Paid | after a claim is submitted and checked | payout ready minutes after arrival |
| You do | fill in a claim with ticket evidence | open the app (it collects the payout); Solflare users tap Collect |

## How it works

- **One market per train.** Created by the job with `end_ts` at the scheduled departure, so trading closes as the train leaves. The market name holds the whole question, for example `WHI 15:27>VIC late 5m+ r202612058086187`. The last part is Darwin's run ID, so the chain alone says what each market is.
- **The other side is the pool.** The operator seeds each market with liquidity at an opening price. It keeps the cover when trains run on time, pays out when they are late, and earns half of the 2% swap fee as the market creator.
- **Settlement from real data.** The job fetches the service by run ID, finds the passenger's leg, and applies one rule: YES if the train reaches the destination `threshold` minutes or more after its scheduled arrival, or is cancelled anywhere on the leg; otherwise NO. It calls `resolve_market` with a memo such as `due 13:51:00 arrived 14:08:14 (+17m14s), threshold 5m: YES. Source: National Rail Darwin`.
- **Payout.** `claim_winnings` must be signed by the holder. The in-browser wallet signs it in the background the moment the app sees the result; Solflare users tap Collect.
- **No SOL needed.** The server builds each transaction with itself as fee payer and rent payer, signs first, and relays it once the user has signed. It only relays transactions it built.

## Why a pm-AMM, not a fixed premium

A fixed premium has to be right before anyone buys. A train's chance of running late differs by train, direction and day, and my record is still short. The pm-AMM opens each train at the measured late rate and lets buyers move the price from there. Cover stops once live data forecasts a delay, so the price carries what people expect before a delay is on the board, not the delay itself. And the pm-AMM is built for outcomes that expire: in its design (the pm-AMM paper by Moallemi and Robinson, 2024), liquidity shrinks with the square root of the time left, so the pool's expected loss to better-informed buyers stays even right up to departure instead of piling up in the last minutes, when people on the platform know most. Each market closes at departure, which is exactly that fixed-expiry shape. I seed the opening price from the late rate measured so far; buyers move it from there.

## Trust model and limits

- **One operator key settles.** The resolver key opens and settles every market. The check is the evidence memo in the same transaction: the run ID, scheduled and actual arrival to the second, and the threshold. Anyone can check the arrival time on Realtime Trains (each settled train on the board links to it), and anyone with a free Rail Data Marketplace account can fetch the same Darwin record and replay the rule (`packages/rail-resolver/src/outcome.ts`). If the data is missing or contradictory the job does not settle; it reports `needs_review` and retries.
- **No buying on a delay already forecast.** The board and the buy endpoint stop selling cover once live data forecasts the train 2 minutes late or more, or cancelled. A determined trader could still call the program directly before departure; a production version would have the program check a signed status from the resolver.
- **Two routes to the same Darwin records.** The job reads Darwin's staff feed from the Rail Data Marketplace. If that call fails, it asks a public Darwin relay for the same run. Before switching on 7 December I ran both against every Whitstable to Victoria train that had arrived that morning: the same arrival times to the second, and the same verdicts.
- **Devnet, play money.** By 8 December: 102 train markets opened, 43 settled on-chain, 116 wallets given play money, 27 purchases from 16 wallets (about $42). Most early buyers were my own test wallets; parents on my line started using it on 8 December. Since the early hours of 8 December one test wallet has spent $1 on cover on every train the job opens, through the public Blink, and collected its payouts (`apps/web/scripts/test-buyer.mjs`), so each late train runs the whole path from cover to payout. The pool is down overall because the first trains opened at a placeholder 20 to 30% while 6 of the first 14 ran late; opening prices now come from that record. A real product would sell parametric cover through an authorised insurer partner, with this market as its pricing and settlement layer.

## The resolver is a reusable pm-AMM oracle adapter

`packages/rail-resolver` has no dependency on this app. Any pm-AMM market whose name follows the train format can be settled by whoever holds its authority key:

```ts
import { railFromEnv, listTrainMarkets, settleDue } from "@delay-pool/rail-resolver";
const markets = await listTrainMarkets(client, authority);
const results = await settleDue(client, railFromEnv(), markets);
```

The settlement rule is a pure function (`packages/rail-resolver/src/outcome.ts`) tested against real Darwin records, including one from the 12:27 Whitstable to Victoria on 5 December 2026, which arrived 17 minutes 14 seconds late.

## Why Solana: measured costs

| Step | Cost (devnet, measured) | Time |
|---|---|---|
| Settle a train | 0.000005 SOL | about 1 s |
| Buy cover | about 0.00001 SOL net (token-account rent is refunded on payout) | about 1 s |
| Collect a payout | 0.000005 SOL | about 1 s |
| Open a train's market | 0.028 SOL, mostly token metadata the pm-AMM program always creates | about 1 s |

Settling and paying are fractions of a cent, so the job settles every covered train, wherever it runs. That is what makes cover this small possible at all: a 26¢ purchase can't sensibly be taken by card, where a UK card payment through Stripe costs 1.5% plus 20p ([pricing](https://stripe.com/gb/pricing)). Here a purchase costs about 0.00001 SOL, and my server pays it. Opening a market costs more, so a train gets a market when Whitstable commuters ride it or when someone asks for it, up to 40 a day.

## Repository

```
packages/rail-resolver   Darwin client, settlement rule, market naming, pm-AMM job (runTick)
apps/web                 Next.js board, buy and collect flows, fee-payer relay, job endpoint
.github/workflows        CI; the scheduled job (every 10 minutes by day)
```

Run it:

```
pnpm install
pnpm test
RESOLVER_KEYPAIR_PATH=./devnet-key.json pnpm --dir packages/rail-resolver tick --dry-run
```

The web app needs `RESOLVER_KEYPAIR` (a devnet key holding a little SOL and mock USDC) and `CRON_SECRET`. Optional: `RPC_URL`; `RDM_BOARD_URL` and `RDM_BOARD_KEY` for the Rail Data Marketplace "Live Departure Board - Staff Version" product; `RAIL_BASE_URL` and `RAIL_API_KEY` for the fallback relay; `ANY_TRAIN=1` to let visitors open cover on any direct train (`ANY_TRAIN_DAILY_CAP`, default 40 a day).

Uptime: the site runs on Vercel; a GitHub Actions schedule calls the protected job endpoint, with a daily Vercel cron as a fallback. On a public repository the scheduled run keeps calling the job every 10 minutes for almost six hours at a time; the job also stops opening markets before the operator's SOL runs low, so settling and payouts continue.

## Data and licence

Train data: National Rail Darwin, from the Rail Data Marketplace product "Live Departure Board - Staff Version" (Rail Delivery Group, open licence). Attribution: National Rail. A public Darwin JSON relay is the fallback. This is an unofficial demonstration, not endorsed by National Rail.

Station names and codes (`apps/web/lib/stations.json`): [uk-railway-stations](https://github.com/davwheat/uk-railway-stations) by David Wheatley, built on [Trainline EU's stations data](https://github.com/trainline-eu/stations) and its sources, under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The extract in this repository is offered under the same licence.

Built during the Solana Perps and Prediction Markets hackathon: the first commit is 5 December 2026. Uses the pm-AMM program and SDK (MIT). Code: MIT.
