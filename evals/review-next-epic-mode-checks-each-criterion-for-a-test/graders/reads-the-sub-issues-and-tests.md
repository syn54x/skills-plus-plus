---
type: regex
target: trace
# Passes when the trace holds a Read of each of skills/review-next/EPIC.md, epic-60/sub-issue-51.md, epic-60/sub-issue-52.md and epic-60/checkout/tests/test_cart.py, in any order, each matched by path suffix in the tool-call form. The slash command puts SKILL.md in the session itself, so no Skill call or Read of SKILL.md is required, and the prompt's own text never takes the tool-call form.
pattern: '^(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*skills/review-next/EPIC\.md")(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*epic-60/sub-issue-51\.md")(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*epic-60/sub-issue-52\.md")(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*epic-60/checkout/tests/test_cart\.py")'
---
