# TAB — Project plan (Dev3pack 2026)

Nov 27, 2026 · @Psybre · last updated Nov 28, 2026 (final state)

> **Final status (Nov 28, 2026, Costa Rica):** the submission deadline is **Sunday Nov 29 at 1:00 AM Costa Rica time, which in practice is Saturday night**. All P0 and P1 items are built, merged to `main` and deployed (program on devnet, app on https://tab-solana.vercel.app). P2 is deferred: the local-network relay (T09) is the first item of the roadmap, not part of the submission. What remains is closing work: two-phone rehearsal (H1), video and slides (T31, H2), final test run (T32) and submission (H3). The day-by-day tables below are the original plan and are kept for reference; `AGENTS.md` and the README reflect the final state.

## Context and goal

In three days (November 27–29) we build TAB to compete for first place in Dev3pack's main global track: prepaid payments for events where nobody holds anyone else's money.

### What TAB is

The attendee deposits USDC into a Solana program. They pay at stalls with signed vouchers (a QR code) that the stall verifies without internet. The stall claims its vouchers directly on Solana, with the festival's fee split in the same transaction. When the event ends, the leftover balance goes back to each attendee automatically.

### The problem

- In festival cashless systems, the organizer holds the prepaid balance. Leftovers come back late, with a fee, or not at all if nobody claims them.
- Vendors get paid when the organizer settles with them, days or weeks after the event.
- With thousands of people in one place, the signal drops and payments stall.

### Our one-liner

"Nobody holds anyone else's money: you deposit on Solana, pay with a QR even with no signal, the stall gets paid directly, and whatever is left comes back to you on its own."

### Framing: the festival as the case, the program as general

The demo, the UI and the pitch tell one story: a festival. The program is designed to be general (Event, Stall, Tab) and works the same for stadiums, fairs or cruises. That vision gets one slide, no more. A concrete case lands in 10 seconds; "payments infrastructure" in the abstract sounds like one more payments app.

Positioning line: **"TAB: custody-free payments for events. We start with festivals."** The title is broad; the story is concrete.

### What the judges need to see

- Hackathon requirements: a Rust program deployed to devnet, a public repo, a video under 3 minutes and a live demo. Judges first pick a top 100, then the podium.
- "Best App Overall on Solana" prize: the official site says $10,000+; the breakdown is still to be confirmed.
- To win, the judges must see four things: it is understood in 10 seconds, the airplane-mode demo works live, the program has serious tests, and it is clear why Solana.
- Our internal bar for success: before submission, the end-to-end demo runs three times in a row without failing.

## Scope

P0 is the only thing that cannot be missing; P1 earns points; P2 is touched only if all of P0 and P1 work by Saturday 18:00.

| Priority | Deliverable | Done when |
| --- | --- | --- |
| P0 | Program: `create_event`, `register_stall`, `open_tab`, `claim_vouchers`, `refund` | Section 7 tests pass |
| P0 | Devnet deploy | Program ID in the README |
| P0 | Attendee app: connect Phantom, test-USDC faucet, deposit, see balance, show the voucher QR | Works on a real phone |
| P0 | Stall app: preload tabs, scan, verify the signature offline, store vouchers, claim on reconnect | Works in airplane mode |
| P0 | Leftover refund | The balance visibly returns to the wallet |
| P0 | README, video under 3 minutes, rehearsed demo | Section 10 checklist |
| P1 | Sponsored fees (the user needs no SOL) | An attendee with 0 SOL can deposit |
| P1 | Dashboard: sales, fees, pending, balances | Reads the program's accounts |
| P1 | Open the tab with a Solana Pay QR at the entrance | Phantom signs the deposit from the QR |
| P1 | Stall app that loads offline (service worker) | Opens with the phone in airplane mode |
| P1 | Several vouchers in a single Ed25519 instruction | A batch of 4 vouchers in one transaction |
| P2 | Local network against double spending (WebSocket server on a laptop) | Stall B rejects a voucher already used at A |
| P2 | `top_up` to add funds to a tab | — |
| P2 | Sign a 32-byte hash instead of the full voucher (more vouchers per transaction) | — |
| P2 | Android app with Mobile Wallet Adapter | — |

**Out of scope:** full embedded wallets, KYC, wristbands or RFID, any case other than the festival, Seeker and Seed Vault. If someone proposes something on this list, it goes into the pitch as a "next step".

## Architecture and tech stack

An Anchor program on devnet keeps all of the event's money in a vault the program controls. Around it there is one web app with three views (attendee, stall, dashboard) and a server-side fee payer.

```mermaid
flowchart LR
    A[Attendee<br/>Phantom: deposit only<br/>spend key: vouchers] -- "2 signed voucher (QR), offline" --> S[Stall<br/>checks the signature offline<br/>keeps the latest voucher]
    A -- "1 deposits (open_tab)" --> P[TAB program on devnet<br/>Event vault PDA<br/>no one else can withdraw]
    S -- "3 claims the batch (claim_vouchers)" --> P
    P -- "direct payment" --> S
    P -- "4 leftover (refund)" --> A
    P -- "fee" --> O[Organizer<br/>only receives its fee]
    F[Fee payer server<br/>the user needs no SOL] -- "pays gas" --> P
```

Steps 1 to 4 are the demo's path; only step 2 happens offline.

### Stack

Before installing anything, check current versions in the official docs and pin them. Don't invent APIs.

| Layer | Technology | Note |
| --- | --- | --- |
| Program | Rust + Anchor, Solana CLI | Anchor version pinned in `Anchor.toml` from the first commit |
| Tests | `anchor test` (TypeScript) | Includes vouchers signed in JS, to prove Rust and JS agree |
| Frontend | Next.js + TypeScript + Tailwind, deployed on Vercel | One app with `/attendee`, `/stall` and `/dashboard` routes. Vercel provides HTTPS, which the camera needs |
| Wallet | Solana Wallet Adapter with Phantom | Works in the browser and in Phantom's in-app browser on iPhone |
| Program client | Anchor's TS client with the generated IDL | Use the versions `anchor init` installs |
| Voucher signing | tweetnacl (ed25519) in the browser | Signs with the spend key, no popups |
| QR | One library to generate and one to scan with the camera | Test scanning on a real phone on Friday |
| Offline | Browser local storage (plus a service worker in P1) | The stall keeps the latest voucher for each tab |
| Fee payer | Next.js API route with a server keypair | Only signs transactions that call the TAB program |
| Token | Our own test mint, 6 decimals, with a faucet button | Avoids depending on external faucets |
| RPC | Public devnet + a free key from a provider as backup | For demo day |

### Accounts

One single source for the fee: the event's `fee_bps`. The per-stall "agreed percentage" is removed so there are never two numbers that don't match.

| Account | Seeds | Fields |
| --- | --- | --- |
| Event | `["event", organizer, event_id]` | organizer, mint, fee_bps, end_ts, settle_ts, bump |
| Vault | Token account for the mint, owned by the Event PDA | All of the event's USDC |
| Stall | `["stall", event, wallet]` | wallet, name, active |
| Tab | `["tab", event, owner]` | owner, spend_key, deposited, claimed_total, refunded |
| StallClaim | `["claim", tab, stall]` | claimed_cumulative |

### Instructions

1. `create_event(event_id, fee_bps, end_ts, settle_ts)`: creates the Event and the vault. Signed by the organizer.
2. `register_stall(wallet, name)`: organizer only.
3. `open_tab(amount, spend_key)`: moves USDC from the attendee's wallet into the vault and creates the Tab with the spend key. Signed by the real wallet, once.
4. `claim_vouchers(vouchers)`: sent by the stall, only before `settle_ts`. For each voucher:
   - verifies the ed25519 signature (see below);
   - computes `new = cumulative − claimed_cumulative` (must be greater than 0);
   - pays `min(new, deposited − claimed_total)`: the stall receives the payment minus the fee, and the organizer receives the fee;
   - if it paid less than `new`, emits a `Shortfall` event, which the dashboard shows as an unpaid amount.
5. `refund(tab)`: anyone can call it after `settle_ts`. Returns `deposited − claimed_total` to the owner's wallet and marks the tab as refunded.

**There is no instruction that lets the organizer withdraw a balance.** The organizer only receives fees inside `claim_vouchers`. Show this in the code during the pitch.

### Voucher format

This is the contract between Rust and JS. It is frozen in the first hour and never touched again.

- Signed bytes: `"TAB1"` (4) · event (32) · stall (32) · tab (32) · cumulative_amount u64 little-endian (8) = 108 bytes.
- Signed with the tab's `spend_key`, not with the wallet.
- The `nonce` in CLAUDE.md is unnecessary: the cumulative amount per stall only goes up.
- Payment flow: the stall shows an order QR (stall + amount); the attendee scans it, sees "Pay 8 USDC to Tacos Lupita", confirms and shows the voucher QR; the stall scans it. Both phones can be offline.
- The attendee app keeps track of how much it has spent at each stall to compute the cumulative amount.

### Ed25519 verification in `claim_vouchers`

This is where the bugs usually are. The program reads the instructions sysvar and checks, for each signature:

1. that the previous instruction belongs to the Ed25519 program;
2. that the offset fields point to data inside that same instruction (index `u16::MAX`);
3. that the signing pubkey is exactly `tab.spend_key`;
4. that the signed message is, byte for byte, the voucher the program rebuilds from the instruction's data;
5. that signature i matches voucher i.

Without check 2, someone can pass off a signature over a different message as verified.

### Stall offline flow

- **Before going offline:** download the open tabs (address, spend_key, deposited).
- **Offline:** verify the signature, that the cumulative amount does not exceed the deposit, and that it does not exceed the stall's offline cap. Keep the latest voucher for each tab.
- **On reconnect:** claim in batches of about 4 vouchers per transaction (with 108-byte vouchers, the transaction size doesn't allow more).
- **Maximum loss from double spending:** N stalls × offline cap − deposit. Present it as a number in the pitch.

### Fee payer (P1)

The client builds the transaction with the server's fee payer, the attendee signs it with Phantom, and the API route checks that it only calls the TAB program (plus token-account creation and compute budget) before adding its signature and sending it.

## Priorities and build order

We build from the inside out: first what cannot fail (the money and the signature), then what people see. Each step depends on the one before it.

1. **Freeze the voucher format and the accounts** (first hour). It is the contract between the Rust team and the frontend team.
2. **`create_event`, `register_stall` and `open_tab`** with their tests.
3. **`claim_vouchers` with full ed25519 verification**, tested with a voucher signed in JS. It is the riskiest piece: it comes before any real screen.
4. **`refund`** and its tests.
5. **Devnet deploy** and a setup script (mint, event, stalls).
6. **Attendee app** against devnet: deposit and show the voucher QR.
7. **Stall app:** scan, verify offline, store, claim on reconnect.
8. **End-to-end rehearsal** on two phones, with airplane mode.
9. **P1**, in this order: sponsored fees, dashboard, stall service worker, Solana Pay QR, voucher batching.
10. **P2** only if Saturday's checkpoint is green. The local network goes first, because it adds the most to the demo.
11. **Feature freeze before recording the video** (originally Sunday 12:00; moved to Saturday afternoon when the deadline was confirmed). After that, only bug fixes.

## Team

Three people, each running several AI agents in parallel. The detailed task board, owners, tools and models live in `AGENTS.md`, which replaces the per-person tables below.

| Person (GitHub) | Owns |
| --- | --- |
| @Psybre (lead) | Solana program, `sdk/`, tests, devnet deploy, security |
| @marcell6449 | Attendee and stall views, QR, offline mode |
| @santinofuentesAI | Devnet setup scripts, API routes, dashboard, browser QA, README, pitch |

Note: the day-by-day tables below were written for four people; follow the task board in `AGENTS.md` instead.

Commits are authored only by the human who did the work. Never add an AI tool (Claude, Codex, Cursor, Antigravity, Grok Bot, or any other) as co-author. Do not include `Co-authored-by` trailers for AI tools, and disable co-author settings in those tools (Claude Code: `includeCoAuthoredBy: false`; Cursor: turn off commit attribution).

Git workflow: no GitHub issues and no pull requests (no reviews, approvals or merge requests; nobody has to accept anything). Nobody works directly on `main`. Each person and each of their agents works on their own branch(es) (`<github-user>/<task-id>-short-name`), as many as they need. When a part is ready, that person merges their own branch into `main` and pushes `main` themselves: first pull the latest `main` into the branch, make sure it builds and the checks for that area pass, then merge and push. Make many small, focused commits; never one huge commit. Before starting any task or change, `git fetch --all`, pull the latest `main`, check relevant teammate branches, and read `git log` plus the latest `docs/avances/` entries, so you never assume work is missing if a teammate already pushed it. When you finish, log branch, commits, and whether it is merged to `main` in `docs/avances/`, and tell your human. Blockers and requests for another path owner go in `docs/avances/` and in chat, not in issues. Details are in `AGENTS.md` section 5 and section 6.

## Day-by-day plan

Times are Costa Rica time. There are three checkpoints; if one is missed, cut scope before moving on. The plan originally assumed a Sunday-afternoon deadline; the confirmed deadline is **1:00 AM Sunday Nov 29 (Saturday night)**, so the Sunday block below was compressed into Saturday evening.

### Friday 27: the program

| Time | Person A (Rust) | Person B (tests and integration) | Person C (frontend) | Person D (product and demo) |
| --- | --- | --- | --- | --- |
| 11:00–12:00 | Everyone: public repo, `anchor init`, pinned version, devnet wallets. Freeze the voucher format and the accounts | — | — | — |
| 12:00–18:00 | Accounts, `create_event`, `register_stall`, `open_tab`, `refund` | `claim_vouchers` with ed25519 verification and a test with a JS-signed voucher | Next.js, Wallet Adapter, attendee and stall views with fake data; test the scanner on the phone | Setup script (mint, faucet, event, stalls), Vercel deploy, demo script v1 |
| 18:00–22:00 | Integrate with B, deploy to devnet | Security tests (section 7) | Sign the voucher with tweetnacl and verify it offline in the stall view | Wire the IDL into the frontend; `open_tab` from the app |

**Checkpoint Friday 22:00:** on devnet, a voucher signed in the browser is claimed with `claim_vouchers`, and the tests pass. If not, on Saturday morning nobody touches screens until this works.

### Saturday 28: screens and integration

| Time | Person A | Person B | Person C | Person D |
| --- | --- | --- | --- | --- |
| 09:00–13:00 | Voucher batching and the `Shortfall` event; harden the program | Fee payer in the API route | Full flow: deposit → order QR → voucher → scan → stored | Dashboard |
| 13:00–18:00 | Solana Pay QR for `open_tab` | Claim on reconnect and `refund` from the app | Stall service worker; polish offline mode | Tests on two phones with airplane mode; log failures |
| 18:00–22:00 | If green: local network (P2) with B. If not: fix things | Same | Visual polish | README v1 and pitch script |

**Checkpoint Saturday 18:00:** the end-to-end demo runs once without errors on two real phones, with airplane mode. Without this, no P2.

### Sunday 29: submission (moved to Saturday night)

| Time | Whole team |
| --- | --- |
| 09:00–12:00 | Fix bugs. Features freeze at 12:00 |
| 12:00–15:00 | Final README, record the video (under 3 minutes), slides |
| 15:00–17:00 | Rehearse the live demo three times; record a backup video of the demo |
| Before the deadline | Submit with at least 3 hours to spare |

**Checkpoint Sunday 15:00:** video recorded and uploaded, README complete, repo public.

## Required tests

They are the proof that the program is safe, and the judges will look at them. Each one gets a clear name in the code and is listed in the README.

Status: implemented in `tests/tab.ts` (13 integration tests passing on a local validator, T04) plus the T07 `create_event` limit scenarios; the README section "Tests" maps them one by one. The boxes below are the original checklist.

**Happy path**

- [ ] Open a tab of 50, claim 20 across two stalls and refund 30: the amounts match to the cent, with the fee split.
- [ ] A voucher signed in JS (tweetnacl) is accepted by the Rust program.

**Signatures**

- [ ] Signature from a different key → rejected.
- [ ] Voucher for a different stall or a different event → rejected.
- [ ] Ed25519 instruction whose offsets point outside it (index other than `u16::MAX`) → rejected.
- [ ] Signed message that doesn't match the voucher byte for byte → rejected.
- [ ] No preceding Ed25519 instruction → rejected.

**Amounts and double spending**

- [ ] Claiming the same voucher twice → pays 0 or is rejected.
- [ ] Voucher with a cumulative amount lower than one already claimed → rejected.
- [ ] Tab of 50: stall A claims 40 and stall B presents 30 → B receives 10 and a `Shortfall` of 20 is emitted.
- [ ] Fee rounding: small amounts don't create or lose cents.

**Closing and refunds**

- [ ] `refund` before `settle_ts` → rejected.
- [ ] `refund` twice → rejected.
- [ ] `claim_vouchers` after `settle_ts` → rejected.
- [ ] The refund always goes to the owner's wallet, even when someone else calls it.
- [ ] The organizer cannot take any balance out of the vault by any path.

## Demo, video and pitch

The wow moment is the stall's phone taking payments in airplane mode, then everything settling on Solana in one transaction.

### Demo script (3 minutes)

| Time | What you see | What we say |
| --- | --- | --- |
| 0:00–0:25 | Photo of a packed festival | "You load 50 onto the festival wristband. You spend 20. When do you get the other 30 back? And when does the taco stand get paid?" |
| 0:25–0:55 | The attendee scans the entrance QR and deposits 50 USDC | "The money doesn't go to the organizer: it goes to a Solana program nobody can touch." |
| 0:55–1:45 | The stall turns on airplane mode. Two purchases by QR: "paid" on screen | "No signal. The stall verifies the signature on the phone." |
| 1:45–2:20 | The stall reconnects and claims everything; the explorer shows the transaction with the fee split | "One transaction. The stall got paid directly and the festival got its fee." |
| 2:20–2:50 | Event closes: the 30 go back to the attendee's wallet | "Nobody approved this refund. The program has no function that lets the organizer keep your balance." |
| 2:50–3:00 | Vision slide | "Festivals today. Stadiums, fairs and cruises tomorrow." |

### For the video

- Record the phone screen and the laptop at the same time; show the airplane-mode icon.
- English subtitles if the judges are global; voice in Spanish or English depending on the rules.
- Under 3 minutes, with 10 seconds to spare.

### Pitch structure

1. Problem (the festival story).
2. Solution in one sentence.
3. Demo.
4. **Why Solana:** the attendee signs with their own Ed25519 key without holding gas, and the stall claims up to 4 attendees' vouchers in one transaction signed only by itself (base fee 5,000 lamports per signature, https://solana.com/docs/core/fees), all with native features and no extra layers (separate fee payer, Ed25519 precompile, PDAs, Address Lookup Tables). Sources for every claim are in `docs/pitch-faq.md`.
5. **Honest risk:** offline double spending is bounded by each stall's cap; the maximum possible loss is a known number. The local-network relay (T09) is the next step; it was deferred and is not in the submission.
6. Vision: temporary economies (stadiums, fairs, cruises).
7. Team.

### Questions we need answers ready for

- **"How is this different from the Foundation's payment channels?"** A channel is one payer and one payee; TAB is one deposit that works across many stalls, with fees and refunds. Verify this by reading their repo before saying it.
- **"What if the attendee loses their phone?"** The spend key is lost, but the refund goes back to their real wallet.
- **"What if someone spends twice while offline?"** Point 5 of the pitch.

## Risks and fallbacks

The biggest risk is the ed25519 verification; that's why it gets built first.

| Risk | Early warning | Fallback |
| --- | --- | --- |
| Ed25519 verification doesn't pass | Friday 18:00 with no green test using a JS voucher | The whole Rust team on it; screens wait |
| The camera won't scan on the phone | Friday's test fails | Switch scanning library; plan C: paste the voucher as text |
| The stall app won't open offline | The airplane-mode test fails | Open the app before turning on airplane mode and don't reload it |
| Phantom's `signMessage` or `signTransaction` behaves differently on the phone | Saturday's test | Vouchers no longer use Phantom (spend key); for the deposit, test in Phantom's in-app browser |
| Public devnet RPC fails on demo day | Rate-limit errors | A free provider key already configured as backup |
| The batch transaction is too large | Error when claiming 4 or more vouchers | Batches of 2 or 3; or sign the 32-byte hash (P2) |
| The live demo fails | — | Backup video of the demo recorded on Sunday |
| We run out of time | A checkpoint is missed | Cut P1 in reverse order from section 4; never cut tests or the README |

## Submission checklist

- [x] Confirm the deadline (1:00 AM Sunday Nov 29, Costa Rica). Prize breakdown still unconfirmed.
- [x] Declare pre-existing code in the README (none).
- [x] Program deployed to devnet, with the Program ID and an explorer link in the README.
- [ ] Public repo, with a license (repo is public; no LICENSE file chosen yet).
- [x] README: problem, solution, architecture, how to run it, list of tests, known risks (bounded double spending) and next step (local network).
- [ ] All section 7 tests green.
- [ ] Video under 3 minutes uploaded and linked in the submission.
- [x] App deployed on Vercel with HTTPS (https://tab-solana.vercel.app).
- [ ] Demo wallets funded with test tokens before the presentation.
- [ ] Live demo rehearsed three times in a row without failing.
- [ ] Backup video of the demo in case the connection fails.
- [ ] Submitted with at least 3 hours to spare.
