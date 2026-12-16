---
"@syn54x/spp": patch
---

`to-tickets` now catches a data shape that two or more Sub-issues read, such as a JSON file one produces and two consume by field. It sends the producer back to harden for one reader of the shape and each consumer back to Consume that reader, so the parsers cannot disagree.
