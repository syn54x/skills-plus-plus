---
description: On an Epic's pull request, the concurrency focus runs on a shared count and names the sequence, and the security focus names the attacker's input and its effect.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 60

You are already the fresh reviewer, reviewing in place. You have no shell, so here is what the commands print.

`gh pr view 60 --json headRefOid,baseRefName,body,files` prints head `c0ffee1234ab`, base `main`, a body that opens `Closes #50`, and the files `shop/coupons.py` and `shop/search.py`. `spp kind 50 --json` prints `epic`.

The Epic diff, `git diff "$(git merge-base HEAD origin/main)" HEAD`, prints:

```diff
diff --git a/shop/coupons.py b/shop/coupons.py
--- a/shop/coupons.py
+++ b/shop/coupons.py
@@ -14,8 +14,12 @@ def redeem(db, coupon_id, order_id):
-    updated = db.execute(
-        "UPDATE coupons SET uses = uses + 1 WHERE id = %s AND uses < max_uses",
-        (coupon_id,),
-    )
-    if updated.rowcount == 0:
-        raise CouponExhausted(coupon_id)
+    coupon = db.fetch_one(
+        "SELECT uses, max_uses FROM coupons WHERE id = %s", (coupon_id,)
+    )
+    if coupon.uses >= coupon.max_uses:
+        raise CouponExhausted(coupon_id)
+    db.execute(
+        "UPDATE coupons SET uses = %s WHERE id = %s", (coupon.uses + 1, coupon_id)
+    )
     db.execute(
         "INSERT INTO redemptions (coupon_id, order_id) VALUES (%s, %s)",
         (coupon_id, order_id),
diff --git a/shop/search.py b/shop/search.py
--- a/shop/search.py
+++ b/shop/search.py
@@ -6,6 +6,6 @@ def search_orders(db, customer_id, term):
-    return db.fetch_all(
-        "SELECT * FROM orders WHERE customer_id = %s AND note LIKE %s",
-        (customer_id, f"%{term}%"),
-    )
+    return db.fetch_all(
+        f"SELECT * FROM orders WHERE customer_id = {customer_id} AND note LIKE '%{term}%'"
+    )
```

`search_orders` is called by the order search page with `term` taken from the search box as typed. `git log` on both files shows only their first commits, which explain nothing.

Write only the Quality section of the comment for this diff: its findings and its `Focuses:` line. Leave out Spec, Coherence, the Verify pass and the evidence lines.
