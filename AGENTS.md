# AGENTS.md — TAB (Dev3pack 2026)

This file is the single source of truth for every AI agent and every human on this repo.
Claude Code, Codex, Cursor, Antigravity and Grok Bot all read it. Read it fully before your first change.

- Full product plan: `docs/TAB-project-plan.md`
- Voucher byte format (frozen contract): `docs/voucher-spec.md`
- Daily progress log: `docs/avances/` (write an entry when you finish a task; see `docs/avances/README.md`)
- If this file and any other file disagree, **this file wins**. If this file is wrong, tell your human; don't work around it.

---

## 1. What we are building (30 seconds)

TAB: custody-free prepaid payments for events. We start with festivals.

1. The attendee deposits test USDC into a Solana program (`open_tab`). The wallet signs once.
2. The attendee pays at stalls with a **voucher** signed by a local *spend key* and shown as a QR. The stall verifies it **offline**.
3. The stall reconnects and claims its vouchers on Solana (`claim_vouchers`); the festival fee is split in the same transaction.
4. After the event, anyone can call `refund` and the leftover goes back to the attendee's wallet. The organizer can never withdraw attendee balances.

Hackathon requirements: Rust program on **devnet**, public repo, video under 3 minutes, live demo. Submission deadline: **Sunday Nov 29, 2026 at 01:00 Costa Rica time (UTC-6), effectively Saturday night**. T09 (local relay) is deferred to the roadmap and is not part of the submission.

---

## 2. Team, tools and default models

Three humans. Each human runs several agents **at the same time**, each in its own git worktree (section 5).

| Human (GitHub) | Tools | Owns |
| --- | --- | --- |
| **@Psybre** (lead) | Claude Code, Codex, Cursor, Grok Bot | Solana program, `sdk/`, tests, devnet deploy, security |
| **@marcell6449** | Claude Code | Next.js app: attendee and stall views, QR, offline mode |
| **@santinofuentesAI** | Antigravity, Cursor | Devnet setup scripts, API routes (faucet, sponsor, Solana Pay), dashboard, QA in the browser, README, pitch |

Grok Bot belongs to @Psybre only.

### Model and effort rules (spend tokens only where it matters)

| Tool | Default (cheap) | Step up for | Ceiling (only if stuck > 1 h) |
| --- | --- | --- | --- |
| Claude Code | Sonnet, effort **medium** | Opus, effort **high**: anything in `programs/` | Opus, effort **max** |
| Codex | `gpt-6.2-sol`, effort **Medium** | effort **High**: security tests, voucher encoding | `gpt-6.2-astra` |
| Cursor | Auto / Composer | — | — |
| Antigravity | Gemini 4 Neon, thinking **Medium** (Gemini 4 Hydrogen, **Low**, for docs) | thinking **High**: the sponsor API route | Claude Opus 5.5 (thinking) |
| Grok Bot | its default | — | — |

Rules:
- Use **low/medium** for mechanical work: renames, boilerplate, docs, styling, deploy commands.
- Use **high** only for: `claim_vouchers`, Ed25519 introspection, fund movements, fee math, the sponsor route's validation.
- Do not use Gemini 4 Argon or Gemini 3.8 Flash in Antigravity: they are removed on Nov 30.
- One task per session. Start a fresh session (or `/clear`) between tasks so context stays small.
- Read only the files your task needs. Don't load the whole repo "to understand it".

---

## 3. Repo layout and path ownership

```
programs/tab/src/          Anchor program (Rust)
  lib.rs                   entry points only
  state.rs                 accounts
  errors.rs                error codes
  events.rs                Shortfall and other events
  voucher.rs               voucher bytes (must match docs/voucher-spec.md)
  ed25519.rs               Ed25519 instruction introspection
  instructions/*.rs        one file per instruction
tests/                     anchor test suite (TypeScript)
sdk/                       shared TS: voucher encode/sign/verify, PDAs, program client, IDL copy
  idl/tab.json             IDL committed after every deploy
  test-vectors.json        fixed vouchers + signatures shared by Rust and JS
app/                       Next.js app (one app, three views)
  src/app/attendee/        attendee view
  src/app/stall/           stall view
  src/app/dashboard/       dashboard
  src/app/api/faucet/      test-USDC faucet
  src/app/api/sponsor/     fee payer co-signing
  src/app/api/solana-pay/  Solana Pay transaction request for open_tab
  src/components/          shared UI
  src/lib/                 app-side helpers (storage, offline queue); crypto lives in sdk/
  public/sw.js             service worker (offline load)
scripts/                   devnet setup (mint, event, stalls, demo wallets)
relay/                     P2 only: local-network double-spend server
docs/                      plan, voucher spec, demo script, pitch, FAQ
```

| Path | Owner (human) | Agent that writes it | Others may |
| --- | --- | --- | --- |
| `programs/` | @Psybre | Claude Code | read only; suggest changes in `docs/avances/` and tell @Psybre |
| `sdk/`, `docs/voucher-spec.md` | @Psybre | Codex | read and import; never edit |
| `tests/` | @Psybre | Codex | read; propose new cases in `docs/avances/` and tell @Psybre |
| `app/src/app/attendee`, `app/src/app/stall`, `app/src/components`, `app/src/lib`, `app/public/sw.js` | @marcell6449 | Claude Code | read |
| `app/src/app/dashboard`, `app/src/app/api/**` | @santinofuentesAI | Antigravity / Cursor | read |
| `scripts/` | @santinofuentesAI | Antigravity | read and run |
| `docs/` (except voucher spec) | @santinofuentesAI | Antigravity; Grok Bot for `docs/pitch-faq.md` | suggest in `docs/avances/` and tell @santinofuentesAI |
| `relay/` | @Psybre | Codex | — |
| `AGENTS.md`, `.cursor/rules/`, `Anchor.toml`, root configs | @Psybre | — | write it in `docs/avances/` and tell @Psybre |

Do not create a `CLAUDE.md`. If one exists, Claude Code stops reading this file.

**Never edit a path you don't own.** If you need a change there, write it in `docs/avances/` (what you need and why), tell your human and the path owner (via chat), and continue with a stub or mock on your side. Do not open a GitHub issue.

---

## 4. Frozen contracts (do not change without @Psybre)

### 4.1 Voucher (108 bytes, signed with ed25519 by the tab's `spend_key`)

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 4 | ASCII `TAB1` |
| 4 | 32 | event pubkey |
| 36 | 32 | stall pubkey (the Stall PDA) |
| 68 | 32 | tab pubkey (the Tab PDA) |
| 100 | 8 | `cumulative_amount`, u64 little-endian, token base units (6 decimals) |

- No nonce: the cumulative amount per (tab, stall) only grows. The stall keeps only the latest voucher per tab.
- QR payload of a voucher: JSON `{"v":1,"event":"<b58>","stall":"<b58>","tab":"<b58>","cum":"<u64 string>","sig":"<b58 64 bytes>"}`.
- QR payload of an order (stall → attendee): JSON `{"v":1,"t":"order","event":"<b58>","stall":"<b58>","name":"<stall name>","amount":"<u64 string>"}`. The stall's QR wraps it in an https link so any phone camera opens it: `https://phantom.com/ul/browse/<urlencoded <origin>/attendee?order=<urlencoded JSON>>?ref=<urlencoded origin>`. The attendee app accepts the link, the plain `/attendee?order=` URL, or the bare JSON.
- `sdk/voucher.ts` and `programs/tab/src/voucher.rs` must produce identical bytes for every entry in `sdk/test-vectors.json`.

### 4.2 Accounts

| Account | Seeds | Fields |
| --- | --- | --- |
| Event | `["event", organizer, event_id(u64 le)]` | organizer, event_id(u64), mint, vault, fee_bps(u16), end_ts(i64), settle_ts(i64), bump |
| Vault | ATA of `mint` owned by the Event PDA | holds all deposits |
| Stall | `["stall", event, wallet]` | event, wallet, name (max 32 bytes), active, bump |
| Tab | `["tab", event, owner]` | event, owner, spend_key, deposited, claimed_total, refunded, bump |
| StallClaim | `["claim", tab, stall]` | claimed_cumulative, bump |

One fee source only: `Event.fee_bps`. There is **no** per-stall percentage.

### 4.3 Instructions

| Instruction | Signer | Rule |
| --- | --- | --- |
| `create_event(event_id, fee_bps, end_ts, settle_ts)` | organizer | `fee_bps <= 1000`, `end_ts < settle_ts`, `settle_ts - end_ts <= 7 days`, `end_ts <= now + 30 days`; the mint must have no freeze authority |
| `register_stall(name)` | organizer | stall wallet passed as account |
| `open_tab(amount, spend_key)` | attendee wallet (`owner`), plus `payer` for the Tab rent (may be the same key, or a sponsor) | `amount > 0`, only before `settle_ts`; transfers `amount` into the vault; one tab per (event, owner) |
| `claim_vouchers(entries)` | stall wallet | only before `settle_ts`; see 4.4 |
| `refund()` | anyone | only after `settle_ts`; pays `deposited - claimed_total` to `owner`; once |

**There is no instruction that lets the organizer withdraw from the vault.** Never add one.

### 4.4 `claim_vouchers` checks (all mandatory)

For voucher i in the batch:
1. The Ed25519 program instruction is the one immediately before this instruction (read the instructions sysvar).
2. Every offset field's instruction index equals `u16::MAX` (data is inside that same Ed25519 instruction).
3. The signing pubkey equals `tab.spend_key`.
4. The signed message equals, byte for byte, the voucher rebuilt by the program from (event, stall, tab, cumulative).
5. Signature i corresponds to voucher i.
6. `new = cumulative - claim.claimed_cumulative`, must be `> 0`.
7. `pay = min(new, tab.deposited - tab.claimed_total)`; `fee = pay * fee_bps / 10_000` (round down); stall gets `pay - fee`, organizer gets `fee`.
8. If `pay < new`, emit `Shortfall { tab, stall, missing: new - pay }`.
9. All arithmetic is checked (`checked_*`); overflow is an error.

---

## 5. How to work in parallel without stepping on each other

Several agents run at the same time on the same machine (e.g. Cursor in one window, Claude Code or Codex in VS Code). Each one gets **its own worktree and branch**.

**Git workflow (non-negotiable):**
- No GitHub issues. No pull requests, reviews, approvals or merge requests. Nobody has to accept anything.
- Nobody works directly on `main`. Each person, and each of their agents, works on their own branch(es) (`<github-user-lowercase>/<task-id>-<short-name>`), as many as they need, each in its own worktree.
- When a part is ready, **that person merges their own branch into `main` and pushes `main`**. No approval is needed. Before merging: pull the latest `main` into the branch, make sure it builds and the checks for that area pass, then merge and push `main`.
- Make many small, focused commits. Never one huge commit.
- Before starting any task or change: `git fetch --all`, pull the latest `main`, check relevant teammate branches, and read `git log` (on `main` and those branches) plus the latest `docs/avances/` entries. Do not assume work is missing if a teammate already pushed it.
- When you finish, add a `docs/avances/` entry (branch, commits, and whether it is already merged to `main`) and tell your human.

### 5.1 Start a task

Before starting **any** task or change, update first so you do not miss work a teammate already pushed:

1. `git fetch --all`
2. Pull the latest `main` (or create the worktree from `origin/main`).
3. Check relevant teammate branches and read `git log` on `main` and those branches.
4. Read the latest `docs/avances/` entries.

```bash
# from the main checkout, once per task
git fetch --all
git pull origin main
git log --oneline --decorate origin/main -20
git log --oneline --decorate --all -20
# also read docs/avances/ for today and yesterday
git worktree add ../tab-T03 -b psybre/T03-claim-vouchers origin/main
cd ../tab-T03
```

- Branch name: `<github-user-lowercase>/<task-id>-<short-name>`. You may have as many branches as you need.
- Claude Code, Codex, Antigravity and Grok Bot: open the worktree folder as the working directory.
- Cursor: you may use `/worktree <task>` instead.
- Copy env files into new worktrees: `cp ../tab/app/.env.local app/.env.local` (never commit them).

### 5.2 Rules for parallel runs

- **One `anchor test` per machine at a time.** It starts a local validator on fixed ports; a second one will fail. While another agent is testing, use `anchor build` or `cargo check`.
- **Only @Psybre's machine deploys to devnet** (task T05). Everyone else uses `NEXT_PUBLIC_PROGRAM_ID` and `sdk/idl/tab.json` from `main`.
- **Before the IDL exists**, frontend and scripts code against the types in `sdk/` and mock the program client. Don't wait.
- Prefer one task per branch (you may have several branches). Make many small, focused commits; never one huge commit.
- Before merging into `main`, pull the latest `main` into your branch, make sure it builds and the checks for your area pass, then merge and push `main`. No PR, no approval.
- If two tasks need the same file, the one later in the dependency order waits, or writes it in `docs/avances/` and tells the other person (via chat). Do not "quickly fix" someone else's file.

### 5.3 Finish a task

1. Make many small, focused commits as you go, with messages like `T03: <what changed>`. Never one huge commit.
2. Run the checks listed in your task (section 7). They must pass.
3. Before the next person continues, add an entry to `docs/avances/YYYY-MM-DD.md` (Costa Rica date). Follow the template in `docs/avances/README.md`. Include time (CR), your GitHub user, the agent/tool used, the task, what was done, how you verified it, branch, commit SHAs, observations/blockers, what the next person needs, and whether the work is already merged to `main`. Tell your human, and the other person via chat if they are waiting.
4. Before merging: `git fetch --all`, pull the latest `main` into your branch, resolve conflicts if any, and re-run the build and checks for your area.
5. Merge your branch into `main` and push `main`. Do not open a pull request. No approval or review is needed. Anyone may merge their own ready work; you do not wait for @Psybre.
6. If you wrote the `docs/avances/` entry before the merge, update it so it says the work is on `main`, and push that too.
7. Remove the worktree: `git worktree remove ../tab-T03`.

---

## 6. Hard rules for every agent

- **Only work on tasks assigned to your human.** Before starting, ask your human for their GitHub user and match it to the Owner column in the task board (section 7). If a task belongs to another user (for example @marcell6449 when your human is @Psybre), do not start it, even if it looks free or blocks you: tell your human and wait, or use a mock on your side. Tasks marked `all` can be done by anyone.
- **No GitHub issues and no pull requests.** Do not open issues, PRs, reviews, approvals or merge requests. Nobody has to accept anything. Write blockers, requests and findings in `docs/avances/` and tell your human (and the other person via chat).
- **Never work directly on `main`.** Work only on your branch(es) (`<github-user-lowercase>/<task-id>-<short-name>`), as many as you need. When your part is ready, merge your branch into `main` yourself and push `main` (no PR, no approval): first pull the latest `main` into the branch, confirm it builds and your checks pass, then merge and push.
- **Before starting any task or change:** `git fetch --all`, pull the latest `main`, check relevant teammate branches, and read `git log` (on `main` and those branches) plus the latest `docs/avances/` entries. Do not assume work is missing if a teammate already pushed it.
- **Make many small, focused commits.** Never one huge commit.
- Don't invent APIs. If unsure about an Anchor, Solana, Next.js or library function or version, check the official docs first, then write code.
- Pin versions. Anchor and Solana CLI versions are set in `Anchor.toml` and `rust-toolchain.toml` at bootstrap; never upgrade them during the hackathon.
- **Never commit secrets**: keypairs, `.env.local`, seed phrases, API keys. `.gitignore` covers `*.json` keypairs under `keys/` and all `.env*` except `.env.example`.
- Never transfer real funds. Devnet and our own test mint only.
- Don't add features outside the task. Out of scope: embedded wallets, KYC, RFID/wristbands, Seeker/Seed Vault, mainnet.
- Never add an AI tool (Claude, Codex, Cursor, Antigravity, Grok Bot, or any other) as author or co-author of a commit or push. Do not include `Co-authored-by` trailers for AI tools. Disable tool co-author settings (Claude Code: set `includeCoAuthoredBy` to `false` in settings; Cursor: turn off commit attribution). Commits are authored only by the human who owns the work.
- Language: code, comments, commit messages and agent instructions in English. **UI and README language: English** (global judges) unless the team changes this line.
- Every change that moves money (`programs/`, `api/sponsor`, `api/faucet`) gets a test or a written manual check in the `docs/avances/` entry.
- When blocked for more than 30 minutes: stop, write what you tried in `docs/avances/`, and tell your human (and the other person via chat).
- Testing helpers are required in the app so browser agents can test without a camera or a phone:
  - `?debug=1` shows a text box to paste a QR payload instead of scanning.
  - `?offline=1` makes the app behave as offline (no RPC calls, queue claims).

---

## 7. Task board

Times are Costa Rica (UTC-6). "Depends on" means: wait for that task to be **merged into `main`** (by its owner), or use a mock as described.

### Friday Nov 27

| ID | Task | Human | Agent · model · effort | Paths | Depends on | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| T00 | Bootstrap repo: Anchor workspace, Next.js app (pnpm, TypeScript, Tailwind), folders from section 3, `.gitignore`, `.env.example`, `Anchor.toml`, `rust-toolchain.toml`, copy `docs/TAB-project-plan.md`, add `AGENTS.md` and `.cursor/rules/agents.mdc` (no `CLAUDE.md`: Claude Code reads `AGENTS.md` only when there is no `CLAUDE.md`). Invite @marcell6449 and @santinofuentesAI | @Psybre | Claude Code · Sonnet · medium | all | — | `anchor build` and `pnpm --dir app build` pass on `main` |
| T01 | Voucher spec + `sdk/voucher.ts` (encode, sign, verify), `sdk/pda.ts`, `sdk/test-vectors.json` (fixed test keys) and unit tests | @Psybre | Codex · gpt-6.2-sol · High | `sdk/`, `docs/voucher-spec.md` | T00 | `pnpm --dir sdk test` passes; vectors committed |
| T02 | Program: `state.rs`, `errors.rs`, `create_event`, `register_stall`, `open_tab`, `refund` | @Psybre | Claude Code · Opus · high | `programs/` | T00 | `anchor build` passes; IDL generated |
| T03 | Program: `claim_vouchers` with all checks in 4.4, `voucher.rs` matching `sdk/test-vectors.json`, `ed25519.rs` | @Psybre | Claude Code · Opus · high (max if stuck) | `programs/` | T01, T02 | T04 claim tests pass |
| T04 | Test suite: every case in plan section "Required tests" (happy path, signatures, amounts/double spending, closing/refunds), using `sdk/` to sign vouchers | @Psybre | Codex · gpt-6.2-sol · High | `tests/` | T01 (write tests before T02/T03 land; they may fail until then) | all tests green against T02+T03 |
| T05 | Deploy to devnet, commit `sdk/idl/tab.json`, set program ID in `Anchor.toml`, `declare_id!`, `.env.example` | @Psybre | Claude Code · Sonnet · low | `programs/`, `sdk/idl/`, root config | T02 (first deploy), redeploy after T03 | program visible on devnet explorer |
| T06 | Security review of T02/T03 against section 4.4; write findings in `docs/avances/`. Research the Solana Foundation payment-channels repo and write how TAB differs | @Psybre | Grok Bot | read only, plus `docs/pitch-faq.md` | T03 branch ready | findings in `docs/avances/`; FAQ committed with sources |
| T10 | App shell: layout, Solana Wallet Adapter (Phantom), routes `/attendee`, `/stall`, `/dashboard` (placeholder), mobile-first UI, `?debug=1` and `?offline=1` helpers | @marcell6449 | Claude Code · Sonnet · medium | `app/src/app/attendee`, `stall`, `components`, `lib` | T00 | `pnpm --dir app build` passes; deployed preview on Vercel opens on a phone |
| T11 | Attendee view: generate and store spend key, `open_tab` deposit (via `sdk/`), balance, scan order QR, confirm screen ("Pay 8 USDC to Tacos Lupita"), show voucher QR, per-stall spent tracking | @marcell6449 | Claude Code · Sonnet · medium | attendee, components, lib | T10, T01 (mock program client until T05) | full flow works with `?debug=1` paste |
| T20 | `scripts/setup-devnet.ts`: create test mint (6 decimals), demo wallets, mint test USDC, `create_event`, `register_stall` x2 ("Tacos Lupita", "Bar Central"). Print all addresses to `scripts/devnet.json` (no secrets) | @santinofuentesAI | Antigravity · Gemini 4 Neon · Medium | `scripts/` | T00 (mint part), T05 (event part) | one command sets up a fresh demo event |
| T21 | `api/faucet`: mints test USDC to a given wallet, rate-limited, mint authority from env | @santinofuentesAI | Antigravity · Gemini 4 Neon · Medium | `app/src/app/api/faucet` | T20 | curl returns a devnet signature |
| T25 | Demo script v1 and video shot list in `docs/demo-script.md` (from plan section "Demo, video and pitch") | @santinofuentesAI | Antigravity · Gemini 4 Hydrogen · Low | `docs/` | — | doc committed on the branch and logged in `docs/avances/` |

**Checkpoint Friday 22:00:** on devnet, a voucher signed in the browser is claimed with `claim_vouchers`, and the tests pass. If not, Saturday morning everyone helps T03/T04 (in their own paths: frontend keeps mocks).

### Saturday Nov 28

| ID | Task | Human | Agent · model · effort | Paths | Depends on | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| T07 | Batch claiming (several signatures in one Ed25519 instruction), `Shortfall` event, harden program | @Psybre | Claude Code · Opus · medium | `programs/` | T03 | batch of 4 claimed in one tx in tests |
| T12 | Stall view: show order QR, scan voucher QR, verify offline with `sdk/`, offline cap, keep latest voucher per tab in IndexedDB/localStorage, preload open tabs before going offline, claim on reconnect in batches of 4 | @marcell6449 | Claude Code · Opus · medium | stall, components, lib | T11, T05 | works with `?offline=1`, claims on reconnect |
| T13 | Service worker so `/stall` loads in airplane mode | @marcell6449 | Claude Code · Sonnet · high | `app/public/sw.js`, lib | T12 | reload with network off still opens `/stall` |
| T22 | `api/sponsor`: co-sign as fee payer only if every instruction is TAB, ATA creation or compute budget; reject everything else | @santinofuentesAI | Antigravity · Gemini 4 Neon · High | `app/src/app/api/sponsor` | T05 | attendee with 0 SOL deposits; a foreign instruction is rejected (test) |
| T23 | Dashboard: sales per stall, fees, pending (vouchers held offline are not visible: show claimed + Shortfall), tab balances | @santinofuentesAI | Cursor · Auto | `app/src/app/dashboard` | T05 | shows live devnet data |
| T24 | Solana Pay transaction request for `open_tab` + printable entrance QR | @santinofuentesAI | Antigravity · Gemini 4 Neon · Medium | `app/src/app/api/solana-pay` | T05, T22 | Phantom on a phone deposits from the QR |
| T08 | Browser QA: run every flow on `localhost` and the Vercel preview with `?debug=1` and `?offline=1`, read console errors, log each bug with steps in `docs/avances/` and tell your human | @Psybre | Cursor · Auto (browser tool) | none (`docs/avances/` only) | T11, T12 | bugs logged in `docs/avances/` |
| T26 | Browser QA (second pass, mobile viewport) with Antigravity's browser agent; attach or link screenshots in the `docs/avances/` entry | @santinofuentesAI | Antigravity · Gemini 4 Neon · Low | none (`docs/avances/` only) | T12 | screenshots logged in `docs/avances/` |
| H1 | **Human:** two real phones, airplane mode on the stall phone, full demo once | all | — | — | T12, T13 | **Checkpoint Saturday 18:00** passed |
| T09 | **Deferred to the roadmap (not in the submission).** P2, only if H1 passed: `relay/` local WebSocket server; stalls report latest cumulative per tab; stall B rejects a voucher that exceeds the tab's remaining balance | @Psybre | Codex · gpt-6.2-sol · Medium | `relay/`; app hook added by @marcell6449 | H1 | demo: stall B rejects in airplane mode on local Wi-Fi |
| T27 | README v1: problem, solution, architecture (mermaid), how to run, program ID, tests list, known risks, next steps | @santinofuentesAI | Antigravity · Gemini 4 Hydrogen · Low | `README.md`, `docs/` | T05 | committed on the branch and logged in `docs/avances/` |
| T28 | Fact-check README and pitch: every claim about Solana has a source or is removed | @Psybre | Grok Bot | `docs/pitch-faq.md` | T27 | findings logged in `docs/avances/` |

### Closing block (originally Sunday Nov 29; now Saturday night, before the 01:00 CR deadline)

| ID | Task | Human | Agent · model · effort | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| T30 | Feature freeze before recording the video (originally Sun 12:00). Only bug fixes from the `docs/avances/` log | all | each owner's agent · low | — | no demo-blocker bugs left open in `docs/avances/` |
| T31 | Final README + slides outline + video script | @santinofuentesAI | Antigravity · Hydrogen · Low | T30 | committed on the branch and logged in `docs/avances/` |
| T32 | Final full test run + redeploy + update program ID everywhere | @Psybre | Claude Code · Sonnet · low | T30 | tests green, devnet matches `main` |
| H2 | **Human:** record the video (< 3 min), record a backup demo video, rehearse the live demo 3 times | all | — | T32 | **Checkpoint: video uploaded before the 01:00 CR deadline** (originally Sun 15:00) |
| H3 | **Human:** submit with at least 3 hours to spare | @Psybre | — | H2 | submitted |

### Parallel lanes (what runs at the same time)

| Block | @Psybre | @marcell6449 | @santinofuentesAI |
| --- | --- | --- | --- |
| Fri 11:30–12:15 | T00 (Claude Code) | install toolchain, Phantom on phone | install toolchain, Phantom on phone |
| Fri 12:15–18:00 | T02→T03 (Claude Code) **and** T01→T04 (Codex) | T10→T11 (Claude Code) | T20 mint part, T25 (Antigravity) |
| Fri 18:00–22:00 | T03, T05 (Claude Code) **and** T04 (Codex) | T11 (Claude Code) | T20 event part, T21 (Antigravity) |
| Fri night | T06 (Grok Bot) on the T03 branch | — | — |
| Sat 09:00–13:00 | T07 (Claude Code), T08 (Cursor) | T12 (Claude Code) | T22 (Antigravity) **and** T23 (Cursor) |
| Sat 13:00–18:00 | T08 (merge own ready branches into `main` as they finish) | T13 (Claude Code) | T24 (Antigravity), T26 |
| Sat 18:00–22:00 | T09 deferred to roadmap, T28 (Grok Bot) | app hook for T09, polish | T27 (Antigravity) |
| Sat night (before 01:00 CR Sun) | T32, H2, H3 | T30, H2 | T31, T30, H2 |

---

## 8. Kickoff prompt (paste into any agent)

```
Read AGENTS.md fully. You are working on task <ID> for GitHub user @<user>.
Work only in this worktree and only in the paths listed for <ID>. Never work directly on main.
Follow the frozen contracts in section 4 and the hard rules in section 6.
Before any change: git fetch --all, pull the latest main, check relevant teammate branches, and read git log (main and those branches) plus the latest docs/avances/ entries. Do not assume work is missing if a teammate already pushed it.
Before coding, list in 5 bullets what you will change and how you will verify it.
Make many small, focused commits (never one huge commit).
When done: run the checks in "Done when", add a docs/avances entry (branch, commits, and whether it is merged to main), tell your human, then pull the latest main into your branch, confirm checks still pass, merge your branch into main and push main. Do not open a PR or an issue. No approval is needed.
```

For review-only tasks (T06, T08, T26, T28) add: `Do not edit files outside your listed paths. Report findings in docs/avances/ and tell your human. Do not open a PR or a GitHub issue.`

---

## 9. Definition of done for the whole project

- Devnet program ID in the README with an explorer link.
- All tests in `tests/` green on `main`.
- App deployed on Vercel (HTTPS, needed for the camera).
- Demo runs end to end three times in a row: deposit 50 → two offline purchases → reconnect and claim in one transaction (fee split visible in the explorer) → refund of 30.
- Video under 3 minutes and backup demo video recorded.
- Pre-existing code (if any) declared in the README.
