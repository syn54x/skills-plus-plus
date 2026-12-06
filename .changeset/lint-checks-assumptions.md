---
"@syn54x/spp": minor
---

`spp lint ticket` now checks the Ticket contract's Assumptions section. A `--pin` run fails a body without it, and any present section fails on a malformed Assumption (`assumption-shape`) or an `unchecked` one (`assumption-unchecked`). Issues pinned by an earlier release keep passing without the section, and `spp kind` still reports them as One-offs or Sub-issues, until they are hardened again.
