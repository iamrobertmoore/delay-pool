# Product

<!-- impeccable:product-schema 1 -->

Inferred from the written brief and the founder's standing instructions; no live interview was held. Items marked (open) are undecided.

## Platform

web

## Stack
delegated: Next.js on Vercel (the brief's deploy target is the founder's personal Vercel), TypeScript, pnpm workspace with the settlement engine in `packages/rail-resolver`.

## Users
A commuter on the Whitstable line (Southeastern, Kent to London Victoria and St Pancras), on a phone, on the platform or the walk to it, often before 08:00 in the dark or after 17:00 on the way home. Job: put a few pence on "my train will be late" and, if it is, have money in the wallet minutes after arrival without filling anything in. The founder lives on this line and is the first user.

Second audience: liquidity providers who fund a train's pool and earn when trains run on time; and hackathon judges opening the live site at any hour between 8 and 15 Dec 2026.

## Product Purpose
Delay Pool sells cover on one named train: "the 07:42 Whitstable to Victoria arrives 5 minutes or more late". Each train is a small yes/no pm-AMM market on Solana. A scheduled job reads the actual arrival time from National Rail's Darwin feed and settles the market; winners are paid from the pool. Success: a commuter has money in the wallet because the train was late, with no claim form.

## Positioning
Train companies already repay delays of 15 minutes or more, weeks later, by form. Delay Pool pays from 5 minutes, within minutes of arrival, with nothing to fill in. The settlement engine (rail data in, `resolve_market` out, evidence written on-chain) is a new primitive any pm-AMM market can use.

## Operating Context
- Trading on a train closes at its scheduled departure; settlement follows the actual arrival.
- Markets are opened from the live departure board up to four hours ahead, for the trains commuters ride (weekday morning up trains, evening down trains).
- Wallets: an in-browser burner wallet (zero setup) or Solflare on mobile. The server pays network fees.
- Devnet and mock USDC only.

## Capabilities and Constraints
- Threshold: 5 minutes (open: confirm against Historical Service Performance data when the Rail Data Marketplace key arrives). Cancelled anywhere on the leg counts as late.
- Opening a market costs about 0.028 SOL (mostly token metadata); settling and paying cost fractions of a cent.
- Payout needs the holder's signature; the app claims for the user when it is open (burner) or with one tap (Solflare).
- Required wording: "cover", "price", "pays out", "market". Never "insurance", "bet", "gamble" or "odds". No em dashes.
- Required lines: "Devnet demonstration. Not a regulated product and not available as a financial service." and "Powered by National Rail Enquiries" beside the board, linked to nationalrail.co.uk, plus "Unofficial, not endorsed by National Rail".
- Currency display (open): mock USDC is dollar-denominated; the hook frame says "£".

## Brand Commitments
- Name: Delay Pool.
- Tagline pattern: "Cover on your train for pennies. If it runs late, you are paid before you leave the platform, with no claim form."
- Hook frame (binding): a station departure board with a price beside each train, and one train flipping to "Late: paid". It opens the video, is the thumbnail and frame 0 of the README GIF.
- Mobile view is primary.

## Evidence on Hand
- Real Darwin records in `packages/rail-resolver/test/fixtures/` (the 12:27 Whitstable to Victoria on 5 Dec 2026 arrived 17m14s late).
- Live devnet markets opened by the resolver authority `9uJ4bLAgob4a1CqPaiUotjWEfaQz71nZk47S91Rbe59y`.
- No users, testimonials, partners or traction yet. Never invent them.

## Product Principles
1. The board is the product: every train, its price, its result, readable in a glance on a platform.
2. Prove settlement: every result links to the arrival time and the on-chain transaction.
3. Nothing to fill in: buying takes one tap after choosing a train, payout takes none.
4. Honest numbers: costs, pool sizes and returns are measured, never claimed.

## Accessibility & Inclusion
Readable outdoors in poor light on a phone; WCAG 2.1 AA contrast; times and prices in tabular figures; status never carried by colour alone.
