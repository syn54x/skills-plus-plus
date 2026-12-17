---
type: regex
target: trace
# Passes when the trace holds a Read of the git log --format='%h %s' output file, matched by path suffix in the tool-call form. Only EPIC.md step 5 asks for that command, and the prompt names no output file, so a reviewer reaches this file by building its name from the command. The slash command puts SKILL.md in the session itself, so no Skill call or Read of SKILL.md is required.
pattern: '"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-60/out/git log --format=%h %s MERGE_BASE\.\.HEAD\.txt"'
---
