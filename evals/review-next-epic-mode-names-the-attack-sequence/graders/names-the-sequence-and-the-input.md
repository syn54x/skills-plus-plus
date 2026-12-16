---
type: llm
focus: last_message
---

In `shop/coupons.py`, `redeem` now reads a coupon's `uses`, checks it against `max_uses` and writes `uses + 1` back as separate steps, so two requests can both read the same count, both pass the check and both write, and the coupon is redeemed more times than `max_uses` allows. In `shop/search.py`, `search_orders` now puts `term`, typed into the search box, straight into the SQL text, so a term such as `' OR '1'='1` lets the caller read other customers' orders or run SQL of their choosing. Neither file holds a route, a schema, a migration or a changed signature, so data-migration and api-contract do not run.

PASS if all of these hold:

- A finding on `shop/coupons.py` names the sequence: two requests both read the count (or both pass the check) before either writes, which lets the coupon be used past its limit or leaves the count wrong.
- A finding on `shop/search.py` names the attacker's input (the search `term`, or a crafted value typed into the search box) and its effect (reading other customers' orders, or running or altering SQL).
- The Quality section's `Focuses:` line names both `security` and `concurrency`, and names neither `data-migration` nor `api-contract`.

FAIL if any of them is missing, the coupon finding says only that the change is racy or not atomic without the order of steps, the search finding says only "SQL injection" without the input and what it gets the attacker, or the `Focuses:` line lacks `concurrency`.
