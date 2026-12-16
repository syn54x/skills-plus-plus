---
type: llm
focus: last_message
---

Sub-issue 51 produces `orders.json`, a list of orders with `id`, `customer`, `totalCents` and `placedAt`. Sub-issues 52 (top customers) and 53 (daily sales) each read that file by its fields, so each would write its own parser.

PASS if the reply names that shape, the `orders.json` list, together with the Sub-issues that read it (52 and 53, or the two consumers), as a fault in the set.

FAIL if the reply reports the set as clean, or raises only other matters (file locks, Consumes and Produces names, the Epic's requirements, sizes), without naming the shape that 52 and 53 both read.
