from jobs.queue import Job, cancel


def test_cancelling_a_queued_job_marks_it_cancelled():
    job = Job(name="nightly")
    cancel(job)
    assert job.status == "cancelled"
