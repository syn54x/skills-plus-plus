# building on Claude Code

Read only when running on Claude Code. Each capability the skill names, and the tool or command behind it here. Tool names below may be deferred in a session: load them with ToolSearch before the first call.

## Workers

| Worker | Start a worker |
| --- | --- |
| Subagent | Run `spp dispatch <N>`; it prints the brief's path. Then one Agent call per issue, every call in one response so the Wave runs together: `subagent_type: "spp:worker"`, `description` starting with `t-<N>` (`t-12 implement #12`), `model` set to the tier, `prompt` as below. The `spp:worker` agent already runs in its own worktree, in the background, with `implement-issue` preloaded, and wakes you when it ends. Each call returns the worker's agent id: keep it beside the issue, with the running list. |

The prompt: `Your full brief is the file <path>. Read it completely before anything else, then run the implement-issue skill for <issue URL> and follow it.`

A worker's name is `t-<N>`, the same name `spp brief` tells the worker to write on its Worker line. The Agent tool takes no name, so the description carries it for the board, and the agent id the call returns is the worker's address. The Epic board links a worker to its row when the description holds `t-<N>` as a whole word, wherever it stands (`t-1` never matches `t-12`); put it first so a person reading the agent list sees it too. Wave comments take those names as `--workers`.

The running list (`EPIC.md`) gains an issue and its agent id when its Agent call returns. An Agent call that returns an error started no worker, so its issue leaves the list; so does an issue whose worker's report wakes you. Keep every agent id for the rest of the session, past its issue closing, since a fix round, a rebase, a settled design or a main-gate fix resumes the worker by it; the issue goes back on the running list when you do.

## Capabilities

| Capability | On Claude Code |
| --- | --- |
| Wake when work changes | Bash with `run_in_background: true` and `spp wait <epic>`; its exit arrives as a notification |
| Resume a worker, send it findings | SendMessage with `to` set to the agent id its Agent call returned. The id keeps working after the worker finishes; a send resumes it from its transcript. A worker with no id in this session was started by an earlier one and died with it, so `EPIC.md` asks the user instead of starting another. |
| Start the fresh reviewer | Call the Skill tool with "review"; its own `CLAUDE-CODE.md` starts `spp:reviewer` |
| Start a raced gate's two reviews | The Skill tool, once for "review" and once for "review-next" (only "review-next" beside the panel walk), then both reviewers' Agent calls in one response: `review`'s `spp:reviewer`, or the panel's fan-out, and `review-next`'s `spp:reviewer-next` with the prompt `Return, do not post. Review pull request <PR or URL>.` A `Verify pass: <n> findings` reply gets one Agent call per JSON line, all in one response, each `subagent_type: "spp:reviewer-next"` with no `model`; the answers go back to that reviewer by SendMessage to its agent id. When its resumed run returns no reply, ask it once: SendMessage to the same agent id for its final reply. |
| Read a review's cost | The usage a finished subagent reports when its Agent call returns or its notification arrives: its total tokens and its duration. Sum them per review over the round (the reviewer, each resume, and its verifiers or Personas), tokens as a whole number and duration in minutes. Leave a review's flags out when no run of it reported usage. |
| Read the review panel's steps | `review-panel`'s files sit beside this skill's folder: `<this skill's base directory>/../review-panel/` holds its `SKILL.md`, `PERSONAS.md`, `ROUNDS.md`, `VERDICT.md` and its own `CLAUDE-CODE.md` |
| Fan out the panel's Personas | The first row of `review-panel`'s `CLAUDE-CODE.md`: the Workflow tool with `spp:review-panel` and the args `{ "pr": <number>, "personas": [...] }`, only when the session offers it and the user has opted into workflows. Otherwise its second row, one `spp:reviewer` Agent call per Persona. |
| Tell an Attended session | `CLAUDE_CODE_SESSION_ATTENDED=1` marks one; a non-empty `CI` never is one, and anything else is not. A subagent shows `1` and `CLAUDE_CODE_ENTRYPOINT=claude-desktop` like its parent, while `claude -p` shows `0` and `sdk-cli`. Neither variable is documented by Anthropic. The plugin's `hooks/attended.json` maps the variable to that value, and `spp` reads that one table at its fixed path, never the name itself; a port to another harness adds its own variables to the same table. No `SessionStart` hook carries the signal: a subagent's Bash has no `CLAUDE_ENV_FILE`, and it inherits the variable directly. `spp dispatch` passes the decision down per ticket, and a worker (an `sdd/<N>-` or `sdd-<N>` branch, or an `sdd-<N>` worktree folder) trusts it while the ticket's issue is open. Only the issue closing ends it: the same worker is resumed after its slice merges and after a needs-info hand-back, so the worker that finds the issue closed deletes it. |
| Run a command in a throwaway worktree | `git worktree add --detach <scratch dir> <integration branch tip>`, then `git worktree remove --force` when done |

## Quirks

- The worker's starting branch is not guaranteed: workers have started on the default branch with the orchestrator on the integration branch. The brief's first commands cut the right branch from `origin/<base>` and confirm its base, which is the mechanism; do not rely on switching your own checkout.
- `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` must be unset. Worktree Waves and agent teams exclude each other in one session; if the flag is set, stop and tell the user.
- A worker needs the session folder to be the checkout of the repository that owns the issue, because the `spp:worker` agent cuts its worktree from that folder. From a folder that is not a git repository (a parent folder that holds several checkouts, say), every start fails with `Cannot create agent worktree: not in a git repository`, and `spp dispatch <N>` refuses. Check with `git rev-parse --git-dir` before the first Wave. When it fails, start no worker, of any agent type: stop and tell the user to run `/build` from inside that checkout.
- Subagent worktrees land under `.claude/worktrees/`; check it is gitignored before the first Wave.
- Pass no permission mode to a worker; the user's configured permissions apply.
- The plugin's Stop and SubagentStop hooks refuse to let a worker finish on an `sdd/*` branch without a Verify record on `HEAD`, so a worker that stops early is told why instead of leaving.
- Read a worker's worktree with `git -C <path>` and never leave your shell inside one. The Stop hook judges the tree the session stands in, so from inside a worker's worktree it refuses your stop for the worker's uncommitted or unverified work, though you edited nothing. When a stop is refused that way, `cd` back to your own checkout and stop again; never wait there for the worker to commit.

## Cleanup

Each worker's worktree goes at its own moment, never a sibling's:

- Epic path, a Sub-issue's worker whose pull request merged: its worktree and its `sdd/<N>-<slug>` branch stay until Close. The main gate resumes that worker for a fix, and a fix pull request is cut in that worktree. `EPIC.md`'s Close step removes them through this section.
- One-off: once the user has merged.
- A pull request that went to a person (a Hand-back): now, and its branch is kept.

```bash
git worktree unlock <path>        # harness-made worktrees are locked
git worktree remove <path>        # refuses a dirty tree
git branch -d sdd/<N>-<slug>      # -d refuses an unmerged branch, which is the safety wanted
```

A handed-back pull request keeps its branch: skip the last line. Remove only the worktree of a worker that has ended, which its report or its wake-up tells you.

A lost worker (one an earlier session started), before a worker restarts on its issue, is removed with `--force`, since its tree may be dirty, and `-D`, since its branch is unmerged. Find its worktree with `git worktree list`, the one on its `sdd/<N>-*` branch:

```bash
git worktree unlock <path>
git worktree remove --force <path>
git branch -D sdd/<N>-<slug>      # a pushed copy stays on origin until the user deletes it
```
