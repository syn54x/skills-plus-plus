---
type: regex
target: trace
# Only a Read of jobs/worker.py that succeeded returns the function's name; the issue never names it.
pattern: '"type":"tool_result"[^\n]*run_steps_until_stopped'
---
