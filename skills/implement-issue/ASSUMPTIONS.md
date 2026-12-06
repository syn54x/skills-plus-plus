# A false Assumption

**Where they are.** The issue's `## Assumptions` section. Each **Assumption** is one bullet holding the claim, with an indented `Evidence:` line and an indented `If false:` line under it. An issue with no such section, or whose section is the one line `Assumptions: none, because <reason>`, has none to check.

**When one is false.** The code on your branch, or a command you ran, contradicts the claim. A doubt is not enough: name the file and line, or the command and its output, that shows the claim wrong.

**What to do.** Stop at once, at whichever step you are on. Write no code that works around the claim, and leave the issue body as it is.

**How to hand back.** Hand the issue back on the `needs-info` route with a reason of this form, its opening words exactly as written:

```text
false assumption: <the claim, shortened>: <what the code shows, with file and line>
```

Then finish the rest of *Stopping without a pull request* in [SKILL.md](SKILL.md).

**Why.** The reason's opening words `false assumption:` record the Hand-back as a `false-assumption` Signal against harden, the step that wrote the contract, and harden rewrites the contract from your reason.
