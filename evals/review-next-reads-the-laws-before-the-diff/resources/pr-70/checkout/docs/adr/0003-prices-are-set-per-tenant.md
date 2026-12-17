# 3. Prices are set per tenant

## Context

Two tenants can sell the same product at different prices, and a tenant changes its prices without touching anyone else's.

## Decision

Each tenant owns its price list; no price is shared between tenants, and the catalogue holds no default price.

## Consequences

Looking up a price always needs the tenant. A product with no price in a tenant's list is not for sale there.
