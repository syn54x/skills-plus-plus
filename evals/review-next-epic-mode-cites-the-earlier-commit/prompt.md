---
description: On an Epic's pull request, Quality reads the history of each touched file and cites the earlier commit a hunk undoes, with no focus triggered.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 60

You are already the fresh reviewer, reviewing in place. You have no shell, so here is what the commands print.

`gh pr view 60 --json headRefOid,baseRefName,body,files` prints head `c0ffee1234ab`, base `main`, a body that opens `Closes #50`, and one file, `shop/totals.py`. `spp kind 50 --json` prints `epic`.

The Epic diff, `git diff "$(git merge-base HEAD origin/main)" HEAD`, prints:

```diff
diff --git a/shop/totals.py b/shop/totals.py
--- a/shop/totals.py
+++ b/shop/totals.py
@@ -1,12 +1,11 @@
-from decimal import Decimal, ROUND_HALF_UP
+from decimal import Decimal
 
 from shop.settings import tax_rate
 
 
 def order_total(lines):
     subtotal = sum(Decimal(line.price) * line.quantity for line in lines)
     tax = subtotal * tax_rate()
-    return (subtotal + tax).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
+    return round(subtotal + tax, 2)
```

`git log --oneline -n 20 origin/main -- shop/totals.py` prints:

```text
9f3a1c7 refactor: totals read the tax rate from settings
4b7e2d9 fix: round order totals half-up, not to even (#212)
1a0c5e3 feat: order totals
```

`git show 4b7e2d9` prints:

```diff
commit 4b7e2d9
    fix: round order totals half-up, not to even (#212)

    round() rounds a half to the even neighbour, so a total of 10.125
    came out as 10.12 while the invoice printer showed 10.13.

diff --git a/shop/totals.py b/shop/totals.py
--- a/shop/totals.py
+++ b/shop/totals.py
@@ -1,4 +1,4 @@
-from decimal import Decimal
+from decimal import Decimal, ROUND_HALF_UP
@@ -8,4 +8,4 @@ def order_total(lines):
-    return round(subtotal + tax, 2)
+    return (subtotal + tax).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
```

Write only the Quality section of the comment for this diff: its findings and its `Focuses:` line. Leave out Spec, Coherence, the Verify pass and the evidence lines.
