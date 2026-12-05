# Delay Pool

Cover on your train for pennies. If it runs late, you are paid before you leave the platform, with no claim form.

Work in progress for the Solana Perps and Prediction Markets hackathon (December 2026). Devnet only: a demonstration, not a regulated product and not available as a financial service.

## What is here so far

- `packages/rail-resolver`: settles a pm-AMM market from National Rail Darwin data. Given a train (Darwin RID), a route and a threshold, it reads the actual arrival time to the second and decides YES (late or cancelled) or NO. Tested against a real Darwin record.

## Run the tests

```
pnpm install
pnpm test
```

Rail data: National Rail Enquiries, under the NRE open data licence. Unofficial, not endorsed by National Rail.
