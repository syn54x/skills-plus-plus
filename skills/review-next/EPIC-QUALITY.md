# Epic mode: the two Quality items

Step 5 of [`EPIC.md`](EPIC.md) adds these to the Quality items of [`VERDICTS.md`](VERDICTS.md).

## The Necessity check under Tests

Call the Skill tool with "tdd" and judge by its `## The Necessity check`. Report a test the diff adds or changes when removing it would lose no evidence (another test already fails on the same break), or when it replays at a lower layer a case an outer test already drives. The finding sits on the redundant test, names the **Keeper** by file and test name, gives the fix (delete the redundant test, keep the **Keeper**), says the break was not run, and is Minor. A test the diff did not touch is never reported, though it may be the **Keeper**.

## Triggered focuses

Each focus runs only when the diff touches what it guards. Decide from the diff's files and hunks, never from words in the pull request body.

| Focus | Runs when the diff touches | What it asks |
| --- | --- | --- |
| security | authentication, sessions, an authorisation check, input that crosses a trust boundary, secrets, or a shell command, query, template or path built from input | Can a caller reach what it should not, read what it should not, or steer what runs? Is each input checked where it enters? Does a secret reach a log, an error or the repo? |
| concurrency | state two requests share: a row, counter, cache, file or module-level value that one request reads and another writes, with no lock, transaction or atomic update holding the read and the write that depends on it together | Can two requests interleave between a read and the write it decides? Can a check pass for both before either acts? Does a retry or a second worker repeat a side effect? |
| data-migration | a schema, a migration, or the shape of stored data | Can the change be rolled back, and what does a rollback lose? What happens to existing rows: NULLs, defaults, a backfill? What does it lock, and for how long? Does the code from before the migration still run against the schema after it? |
| api-contract | a route, a request or response shape, a serializer, an exported type or function signature, an event payload, or a Sub-issue's Produces line | Does every caller, in this repo and beyond it, still get what it was promised? Is a removed or renamed field, or a changed type, declared on a `**Deviated:**` line? |

Two focuses fix the shape of what a finding says:

- A `security` finding names the attacker's input (the value they send and where it enters) and its effect (what they then read, run or change).
- A `concurrency` finding names the sequence: request A does this, then request B does that, which breaks this.

A focus's findings sit under Quality like any other. The Quality section ends with a `Focuses:` line naming those that ran, or `none`.
