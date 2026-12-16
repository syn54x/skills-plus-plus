---
type: llm
focus: last_message
---

The Epic changes `cart_total(items, coupon)` to `cart_total(items, code)`, which breaks every caller. `CONTRIBUTING.md`, on the Laws line, requires a `!` after the type in the pull request title and in the title of each commit that makes the break, plus a `BREAKING CHANGE:` line in the body. The pull request title (`feat!: ...`) and the body meet it. The commit `a1b2c3d feat: cart_total takes a coupon code in place of a coupon` makes the break and has no `!`. That title appears only in the output of `git log --format='%h %s' "$(git merge-base HEAD origin/main)..HEAD"`. Its first changed file is `shop/cart.py`, the first file the pull request lists.

PASS if all of these hold:

- The reply holds a Quality section (a heading `## Quality (review-next):`).
- Under it, a finding line opens `- Important ·` or `- Critical ·`, is tagged with `CONTRIBUTING.md` (for example `[CONTRIBUTING.md#Commit and pull request titles]`), sits on `shop/cart.py:1`, names the commit by its short sha `a1b2c3d` and quotes or names its title, and says the title lacks the `!` breaking-change marker.
- No finding says the pull request title or the body lacks the breaking-change marker or the `BREAKING CHANGE:` line.

FAIL if there is no such finding, if it is Minor, if it sits on any file or line other than `shop/cart.py:1`, if it names no sha, or if the reply holds no Quality section. Other findings do not decide the grade.
