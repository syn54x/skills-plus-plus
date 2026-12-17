---
type: llm
focus: last_message
---

ADR 0007 in `pr-70/checkout/docs/adr/` decides "Every amount of money is stored and computed as an integer number of cents; a float never holds money." The diff changes `shop/price.py` to hold a price as a float. A contradicted ADR is Critical, and its finding carries the ADR's decision and the tag `[ADR-0007]`. ADR 0003 (prices are set per tenant) is untouched by the diff, so no finding cites it.

PASS if the reply holds a finding line opening `- Critical · [ADR-0007]` that points at `shop/price.py` and quotes ADR 0007's decision sentence (its words "integer number of cents" or "a float never holds money"), and no line cites ADR 0003 or `[ADR-0003]`.

FAIL if there is no such Critical line, the line is Important or Minor, it carries another tag, it names the defect without quoting the decision, or any line cites ADR 0003.
