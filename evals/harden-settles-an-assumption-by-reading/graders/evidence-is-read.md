---
type: regex
target: last_message
# An Evidence line of kind read that names the worker file on the same line: the status-check claim settled by reading.
pattern: 'Evidence:\s*read\b[^\n]*jobs/worker\.py'
---
