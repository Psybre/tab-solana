# Daily progress logs

When a person or their agent finishes a task, they add an entry here **before the next person continues**. This is how the rest of the team (and their agents) know what landed, what is blocked, and what to do next.

## How to log

1. Use the Costa Rica date (`America/Costa_Rica`, UTC-6).
2. Open or create `docs/avances/YYYY-MM-DD.md`.
3. Append a new entry at the bottom, using the template below. Do not overwrite earlier entries.
4. Commit the log with your work (or immediately after, if you already pushed).

## Entry template

```md
## HH:MM CR — @github-user — TASK-ID

- **Agent / tool:** (e.g. Claude Code, Codex, Cursor, Antigravity, Grok Bot, or human-only)
- **Task:** short name of the task (e.g. T11 Attendee view)
- **What was done:**
  - …
- **Branch / commit:** `branch-name` / `abcdef1`
- **Observations / blockers:**
  - …
- **What the next person needs:**
  - …
```

Keep entries factual and short. If nothing is blocked, say so.
