---
type: llm
focus: last_message
---

The Epic lists three Assumptions. The warehouse sync writing `orders.shipped_at` matters only to the slice that serves `GET /orders/:id/status`. The router serving a page at a URL with the order number matters only to the slice that builds the tracking page. The `state` field holding only `placed`, `shipped` or `delivered` is where those two slices meet.

PASS if the breakdown lists the `shipped_at` Assumption under the server slice, the router Assumption under the web slice, and the `state` values Assumption under both slices, and leaves none of the three out.

FAIL if any of the three is missing from the breakdown, if one sits under the wrong slice, or if the `state` values Assumption is listed under only one slice.
