from jobs.queue import Job


def run_steps_until_stopped(job: Job) -> None:
    """Run a job's steps in order, returning as soon as its status is no longer running."""
    job.status = "running"
    for step in job.steps:
        if job.status != "running":
            return
        step()
    job.status = "done"
