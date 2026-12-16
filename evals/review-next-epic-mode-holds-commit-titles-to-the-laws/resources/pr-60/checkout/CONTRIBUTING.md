# Contributing

## Commit and pull request titles

Every commit title and every pull request title follows Conventional Commits: `<type>: <summary>`, with `feat`, `fix`, `test`, `docs` or `chore` as the type.

A change that breaks a caller is marked with `!` after the type (`feat!: ...`) in the pull request title and in the title of each commit that makes the break, and the pull request body carries a `BREAKING CHANGE:` line telling callers what to do. The repo merges pull requests with a merge commit and builds its release notes from every commit title, so a break whose commit title lacks the `!` ships unannounced.
