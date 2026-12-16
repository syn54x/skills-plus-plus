# Sub-issue 52: Print the top customers

Labels: `size:S`

## Parent

Epic 50: Report on a nightly export of orders

## Blocked by

51

## What to build

The `shop top-customers` command, which prints the customers who spent most, highest first. Once it merges, `shop top-customers` prints one line per customer with their total.

## Acceptance criteria

- [ ] `shop top-customers` reads `orders.json` and prints each customer once with the sum of their `totalCents`.
- [ ] The lines are ordered by total, highest first.
- [ ] A missing `orders.json` prints an error and exits 1.

## Files owned

Create: `shop/top-customers.ts`
Modify: `shop/cli.ts`
Test: `shop/top-customers.test.ts`

## Interfaces

Consumes: `orders.json` from 51, a JSON list of `{ id, customer, totalCents, placedAt }`
Produces: none

## Test scenarios

- Three orders from two customers print two lines, the larger total first.
- A missing file exits 1.

## Verify

```bash
npm test -- shop/top-customers.test.ts
```
