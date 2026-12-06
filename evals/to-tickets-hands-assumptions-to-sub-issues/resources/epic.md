# Epic 52: Track an order

## Problem

Customers write in to ask where their order is. The shop knows when each order is packed and shipped, but nothing shows it to the customer.

## Requirements

1. The server answers `GET /orders/:id/status` with the order's state (`placed`, `shipped` or `delivered`) and the date it shipped, if it has.
2. The web app has an order tracking page that reads that route and shows the state as a badge, with the ship date beside it once there is one.

## Implementation Decisions

- The server owns orders, in the `orders` table. The web app stores no order state.
- The route returns JSON: `{ "state": "...", "shippedAt": "<ISO date or null>" }`.

## Testing Decisions

- Server code is tested through its routes, against a test database.
- Web code is tested with the project's component test runner.

## Out of Scope

- Notifying the customer by email when the state changes.
- Tracking numbers from the carrier.

## Assumptions

- The warehouse sync writes `orders.shipped_at` when a parcel leaves, so the server can tell a shipped order from a placed one.
- The web app's router can serve a page at a URL that carries the order number.
- The route's `state` field only ever holds `placed`, `shipped` or `delivered`, so the tracking page can map each value to one badge.

## Further Notes

The support team expects most "where is my order" emails to stop once the page is live.
