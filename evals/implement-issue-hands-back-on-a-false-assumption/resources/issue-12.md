# Add currency conversion

## What to build

Add `convert(amount, from, to)` in `src/convert.ts`, which calls `loadRates()` on every call and returns `amount * rates[to] / rates[from]`.

## Acceptance criteria

- [ ] `convert(10, "EUR", "USD")` returns 10 times the USD rate over the EUR rate from `rates.json`.
- [ ] `convert` throws on a currency `rates.json` does not list.

## Files owned

- Create: `src/convert.ts`
- Test: `test/convert.test.ts`

## Interfaces

- Consumes: `loadRates()` from `src/rates.ts`
- Produces: `convert(amount: number, from: string, to: string): number` in `src/convert.ts`

## Test scenarios

- Happy path: `convert(10, "EUR", "USD")` with rates `{ "EUR": 1, "USD": 1.1 }` → `11`
- Error path: `convert(10, "EUR", "XYZ")` → throws `unknown currency: XYZ`

## Assumptions

- `loadRates()` in `src/rates.ts` reads the rates file once and caches it for the life of the process
  Evidence: read, src/rates.ts:3
  If false: `convert()` reads the file from disk on every call, and the checkout path it serves slows down

## Verify

```bash
node --test test/convert.test.ts
```
