from dataclasses import dataclass, field
from typing import Callable


@dataclass
class Job:
    name: str
    steps: list[Callable[[], None]] = field(default_factory=list)
    status: str = "queued"


def cancel(job: Job) -> None:
    """Cancel a job that has not started yet."""
    if job.status == "queued":
        job.status = "cancelled"
