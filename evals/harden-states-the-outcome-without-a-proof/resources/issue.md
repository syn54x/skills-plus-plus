# Issue 44: Two imports started at once store each row twice

## Parent

None. This is a One-off.

## Problem

When two imports of the same file start at the same moment, every row in the file ends up in the store twice. One import on its own stores each row once.

## Plan

Take `fcntl.flock` on a lock file at the top of `run_import`, so the second import waits until the first has finished and then finds every row already stored.

## Verify

```bash
python -m pytest tests
```
