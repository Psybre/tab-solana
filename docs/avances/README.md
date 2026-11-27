# Daily progress logs

When a person or their agent finishes a task, they add an entry here **before the next person continues**. This is how the rest of the team (and their agents) know what is on a branch, what is already on `main`, what is blocked, and what to do next.

Do not open a GitHub issue or a pull request. Log blockers, requests and findings here, then tell your human (and the other person via chat). Nobody works directly on `main`: work on your own branch, then merge that branch into `main` yourself when the part is ready (pull latest `main` first, confirm your area builds and tests pass, then merge and push). No approval is needed.

**Make many small, focused commits. Never one huge commit.**

Before starting any task, agents must `git fetch --all`, pull the latest `main`, check relevant teammate branches, and read `git log` plus these avances entries, so they do not assume work is missing if a teammate already pushed it.

## How to log

1. Use the Costa Rica date (`America/Costa_Rica`, UTC-6).
2. Open or create `docs/avances/YYYY-MM-DD.md`.
3. Append a new entry at the bottom, using the template below. Do not overwrite earlier entries.
4. Commit the log on your task branch with your work (in a small, focused commit), then merge the branch into `main` when the part is ready. If you merge after writing the entry, update it so **Merged to main** is accurate.

## Entry template

```md
## HH:MM CR — @github-user — TASK-ID

- **Agent / tool:** (e.g. Claude Code, Codex, Cursor, Antigravity, Grok Bot, or human-only)
- **Task:** short name of the task (e.g. T11 Attendee view)
- **What was done:**
  - …
- **Branch / commits:** `branch-name` / `abcdef1`, `abcdef2`
- **Merged to main:** yes / no
- **Observations / blockers:**
  - …
- **What the next person needs:**
  - …
```

Keep entries factual and short. If nothing is blocked, say so. Always include the branch, the commit SHAs, and whether the work is already merged to `main`.
