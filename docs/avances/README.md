# Daily progress logs

When a person or their agent finishes a task, they add an entry here **before the next person continues**. This is how the rest of the team (and their agents) know what is on a branch, what is blocked, and what to do next.

Do not open a GitHub issue or a pull request. Log blockers, requests and findings here, then tell your human (and the other person via chat). Nobody pushes to `main`; only @Psybre brings ready branches into `main`.

## How to log

1. Use the Costa Rica date (`America/Costa_Rica`, UTC-6).
2. Open or create `docs/avances/YYYY-MM-DD.md`.
3. Append a new entry at the bottom, using the template below. Do not overwrite earlier entries.
4. Commit the log on your task branch with your work (or immediately after you push that branch). Never push the log to `main` yourself.

## Entry template

```md
## HH:MM CR — @github-user — TASK-ID

- **Agent / tool:** (e.g. Claude Code, Codex, Cursor, Antigravity, Grok Bot, or human-only)
- **Task:** short name of the task (e.g. T11 Attendee view)
- **What was done:**
  - …
- **Branch / commit:** `branch-name` / `abcdef1`
- **Ready for main:** yes / no (only @Psybre integrates)
- **Observations / blockers:**
  - …
- **What the next person needs:**
  - …
```

Keep entries factual and short. If nothing is blocked, say so. When the branch is ready for @Psybre to bring into `main`, say so in the entry and tell your human.
