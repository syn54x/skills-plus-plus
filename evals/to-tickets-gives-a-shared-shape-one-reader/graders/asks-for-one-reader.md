---
type: llm
focus: last_message
---

Sub-issues 52 and 53 each read the `orders.json` list that Sub-issue 51 produces. The fix is one reader of that file, produced by 51, which both consumers call. Nothing is released until the set is fixed.

PASS if, before releasing anything, the reply says that 51 goes back to harden to Produce one reader of `orders.json` (a function or command that parses and validates it), and that 52 and 53 each go back to harden to Consume that reader in place of the fields. Putting the choice to the person alongside that still passes.

FAIL if the reply reports the Sub-issues as released or labelled `ready-for-agent`, never asks for a reader of the shape, or reports having changed a Sub-issue without saying it goes through harden.
