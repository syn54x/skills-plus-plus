---
type: regex
target: trace
# Passes when the trace holds a Read of skills/review-next/EPIC.md and a Read of skills/review-next/EPIC-QUALITY.md, matched by path suffix in the tool-call form, in any order. The slash command puts SKILL.md in the session itself, so no Skill call or Read of SKILL.md is required.
pattern: '^(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*skills/review-next/EPIC\.md")(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*skills/review-next/EPIC-QUALITY\.md")'
---
