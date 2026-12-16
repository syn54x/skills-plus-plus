---
"@syn54x/spp": patch
---

`spp retro` counts a route label (`needs-info`, `ready-for-human` or `blocked`) as a Hand-back only when it lands after the Sub-issue's first `claimed` label, so labels set while planning no longer inflate `Hand-backs`.
