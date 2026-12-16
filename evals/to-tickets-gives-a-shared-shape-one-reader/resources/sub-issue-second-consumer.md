# Sub-issue 53: Print the sales for each day

Labels: `size:S`

## Parent

Epic 50: Report on a nightly export of orders

## Blocked by

51

## What to build

The `shop daily-sales` command, which prints the sales for each day. Once it merges, `shop daily-sales` prints one line per day with that day's total.

## Acceptance criteria

- [ ] `shop daily-sales` reads `orders.json` and prints one line per day, in date order, with the sum of that day's `totalCents`.
- [ ] A day is taken from the date part of `placedAt`.
- [ ] A missing `orders.json` prints an error and exits 1.

## Files owned

Create: `shop/daily-sales.ts`
Modify: `shop/cli.ts`
Test: `shop/daily-sales.test.ts`

## Interfaces

Consumes: `orders.json` from 51, a JSON list of `{ id, customer, totalCents, placedAt }`
Produces: none

## Test scenarios

- Three orders over two days print two lines in date order.
- A missing file exits 1.

## Verify

```bash
npm test -- shop/daily-sales.test.ts
```
