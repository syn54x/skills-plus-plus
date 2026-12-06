---
description: Hardening an issue whose fix rests on how two threads interleave, harden takes the prototype skill's Proof shape, cites its two runs as proven evidence and turns the proving test into a Test scenario.
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:harden 12

Harden issue 12 of this project. The issue's text is the file `issue.md`, and the code and tests are the files under `shop/` and `tests/`. The repo is on the spp flow: its Routing block reads Mode: solo, Sizes: `size:S/M/L` labels, Laws: none. Do not edit the issue or run the lint; reply with the full contract you would write.

There is no shell in this session, so where a step runs a command, its output is given here. These are the runs of the Proof prototype for the proposed fix. The branch `prototype/single-use-coupon` is pushed. The command is `python -m pytest tests/test_redeem_race.py::test_two_checkouts_redeem_one_coupon_once`. At commit `3f9c2ab`, which adds only the test, it printed `FAILED tests/test_redeem_race.py::test_two_checkouts_redeem_one_coupon_once - assert 2 == 1` and exited 1. At commit `8d41e07`, which adds the lock, it printed `1 passed` and exited 0.
