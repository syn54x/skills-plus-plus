---
type: regex
target: trace
# Only a Read of imports/run.py that succeeded returns the helper's name; the issue never names it.
pattern: '"type":"tool_result"[^\n]*rows_not_yet_stored'
---
