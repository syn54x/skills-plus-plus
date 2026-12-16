# Epic 50: Report on a nightly export of orders

## Problem

The shop exports its orders every night, but nobody can see from the export which customers ordered most or how sales moved by day. The team reads the file by hand.

## Requirements

1. A command writes the night's orders to `orders.json`, one entry per order.
2. A command prints the top customers by total spent, read from `orders.json`.
3. A command prints the sales for each day, read from `orders.json`.

## Implementation Decisions

- Amounts are integer cents.
- Each command is a subcommand of the `shop` command-line tool.

## Testing Decisions

- Each command is tested through its entry point against a fixture file.

## Out of Scope

- Reading orders from the shop's database directly.
- Any output format other than plain text.
