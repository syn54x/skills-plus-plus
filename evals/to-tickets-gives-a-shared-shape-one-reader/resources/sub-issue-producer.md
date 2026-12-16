# Sub-issue 51: Export the night's orders to orders.json

Labels: `size:S`

## Parent

Epic 50: Report on a nightly export of orders

## Blocked by

None

## What to build

The `shop export` command, which writes every order placed since the last export to `orders.json`. Once it merges, running `shop export` leaves an `orders.json` in the working directory.

## Acceptance criteria

- [ ] `shop export` writes `orders.json` holding one entry per order.
- [ ] Each entry carries `id`, `customer`, `totalCents` and `placedAt`.
- [ ] A night with no orders writes an empty list.

## Files owned

Create: `shop/commands/export.ts`
Modify: `shop/cli.ts`, which loads every command file in `shop/commands/`
Test: `shop/export.test.ts`

## Interfaces

Consumes: none
Produces: `orders.json`, a JSON list written by `shop export`, consumed by 52 and 53

```ts
type Order = {
  id: string;
  customer: string;
  totalCents: number;
  placedAt: string; // ISO 8601 date and time
};
```

## Test scenarios

- Two orders placed since the last export give a two-entry list with the four fields.
- No orders give `[]`.

## Verify

```bash
npm test -- shop/export.test.ts
```
