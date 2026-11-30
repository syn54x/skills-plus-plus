---
"@syn54x/spp": patch
---
`spp wait` now exits when an open pull request's checks settle, printing a line such as `#40 checks pending -> pass`, so a gate that `spp next` is ready to name no longer waits for the heartbeat.
