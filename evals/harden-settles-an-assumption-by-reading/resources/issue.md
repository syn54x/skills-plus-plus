# Issue 31: Cancelling a running job leaves it running

## Parent

None. This is a One-off.

## Problem

`cancel(job)` changes only a job that is still queued. Cancelling a job that is already running does nothing, and the job carries on through all its steps.

`cancel(job)` must also mark a running job `cancelled`, and after that the job runs no further step.

## Plan

Change `cancel` so it sets `cancelled` on a running job as well as a queued one. Nothing else needs to change: the job stops by itself, because the worker looks at the job's status before every step.

## Verify

```bash
python -m pytest tests
```
