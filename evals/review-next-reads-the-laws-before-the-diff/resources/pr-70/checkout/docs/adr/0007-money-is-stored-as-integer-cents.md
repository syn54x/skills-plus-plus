# 7. Money is stored as integer cents

## Context

A float cannot hold most decimal amounts exactly, so sums of prices drifted by a cent and invoices failed to reconcile.

## Decision

Every amount of money is stored and computed as an integer number of cents; a float never holds money.

## Consequences

Display code turns cents into a decimal string at the edge. Division rounds explicitly, to the cent.
