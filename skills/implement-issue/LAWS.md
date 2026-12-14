# Laws lines that name their sites

Step 6 drafts one Laws line per Law the diff engages. A Law that says something about every line of one sort needs more than a claim: its line lists the places the claim covers.

A **site** is one line the diff adds or changes that such a Law governs. The sorts that come up most:

- every refusal (a `throw`, an error result, an exit with a message) names its fix;
- every fallback (a default, a catch that carries on, a retry) says it was taken;
- every copy of a block of code or text stays in step with its siblings;
- every message a user reads follows the repo's voice.

A Law about the change as a whole (`Closes #N` on line one, the changelog untouched) is not about a sort of line. It keeps one line saying how the diff complies, with no sites.

## The walk

For each Law that governs a sort of line:

1. Search the diff for that sort, reading `git diff origin/<base>...HEAD`, not memory. Search by the shape of the line (`throw`, `catch`, `??`, a repeated block), and open any hunk the search cannot judge.
2. Check each site against the Law, one at a time.
3. Repair each site that breaks the Law, as its own commit, then run step 5 again.
4. Write the Law's line with every site as `file:line`, as the pushed head numbers them: `AGENTS.md#R-1: every refusal names its fix: src/a.ts:12, src/a.ts:30`.

A diff with no site of that sort gets a line that says so: `AGENTS.md#R-1: no refusal added or changed`.

A source with no engaged Law keeps a single `n/a: <reason>`.

A fix round runs step 6 again, so the walk runs again over the diff with the fix in it, and the lines are rewritten.
