# review on Claude Code

Read only when running on Claude Code. Each capability `SKILL.md` names, and the tool or command that provides it here.

| Capability | On Claude Code |
| --- | --- |
| Start a fresh read-only reviewer | The Agent tool with `subagent_type: "spp:reviewer-next"` and the prompt `Review pull request <PR or URL>.` word for word, or in return mode `Return, do not post. Review pull request <PR or URL>.`, with nothing before or after it. The agent preloads this skill and has no edit tools. Without the spp plugin's agents, a general-purpose agent told to follow this skill and edit nothing. |
| Call another skill | The Skill tool. A plugin skill may be listed under its plugin's prefix: the Friend shows as `ponytail:ponytail-review`. |
| Is the Friend available? | `ponytail-review`, with or without the `ponytail:` prefix, is in the session's list of available skills. |
| Start a fresh verifier | One Agent call per finding, all in one response, each with `subagent_type: "spp:reviewer-next"` and no `model`. Its prompt holds only that finding's JSON line, the head checkout path and the diff file path, as the agent's **A finding.** job reads them. |
| Send the reviewer the answers | SendMessage with `to` set to the agent id the reviewer's Agent call returned, and the verifiers' replies as the message, one per line. The send resumes the reviewer from its transcript, draft and worktree intact. The reviewer delivers its reply with `SubagentHandback`, once per run, the resumed run included; text that only ends the run is not delivered. When the resumed run ends with no reply, ask it once: SendMessage to the same agent id. |
| Throwaway worktree | `git worktree add --detach <scratch dir> "$HEAD"`; remove it with `git worktree remove --force` when the review is posted. |
| Run Verify | Bash, `cd <scratch dir> && spp verify N` (the plugin puts `spp` on the Bash tool's PATH). The fresh worktree is clean, as `spp verify` requires; the `refs/notes/sdd-verify` note it writes stays local. |

A subagent cannot start another subagent, so the session that started the reviewer starts its verifiers (`VERIFY.md` step 2), and the reviewer runs `ponytail-review` through the Skill tool in its own context, after its draft is saved, as `PONYTAIL.md` orders.
