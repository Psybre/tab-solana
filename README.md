![TAB — Offline, custody-free festival payments on Solana](docs/assets/tab-hero-banner.png)

# TAB: Custody-Free Prepaid Payments for Events

> **Nobody holds anyone else's money.** Attendees deposit USDC once into a Solana program vault that no person controls, pay festival stalls with signed QR vouchers that the stall verifies **with no internet**, stalls settle on-chain in batches with the festival fee split in the same transaction, and every leftover cent goes back to the attendee's wallet automatically after the event.

**TAB: custody-free payments for events. We start with festivals.**

Built during the **Dev3pack 2026 Solana Hackathon** (Nov 27–29, 2026) by a three-person team in Costa Rica.

| | |
| --- | --- |
| **Live app (devnet, HTTPS)** | https://tab-solana.vercel.app |
| **Demo video (< 3 min)** | _link coming_ |
| **Program ID (devnet)** | [`DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV`](https://explorer.solana.com/address/DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV?cluster=devnet) |
| **Demo event (devnet)** | [`ABnPYSivsHT7GovHUe19RUQf1HTNKm9pKuLSRdfGkk95`](https://explorer.solana.com/address/ABnPYSivsHT7GovHUe19RUQf1HTNKm9pKuLSRdfGkk95?cluster=devnet) (5% festival fee) |
| **Event vault (devnet)** | [`5CYbjrn7qgQphtBRJkacYb7LPERUaMKX1d62JLTn8dPn`](https://explorer.solana.com/address/5CYbjrn7qgQphtBRJkacYb7LPERUaMKX1d62JLTn8dPn?cluster=devnet) |
| **Test USDC mint (devnet, 6 decimals, no freeze authority)** | [`4tNqQTk1gWkqzZy6D4cwuNbs52G4XCMDi6c2so5ncNus`](https://explorer.solana.com/address/4tNqQTk1gWkqzZy6D4cwuNbs52G4XCMDi6c2so5ncNus?cluster=devnet) |
| **Stack** | Rust + Anchor 1.2.2 · TypeScript SDK · Next.js on Vercel · Phantom · Solana Pay |
| **Tests** | 5 Rust unit · 7 SDK · 145 app/API (Vitest) · 13 Anchor integration (local validator) |

![TAB App Showcase — Attendee Pass, Offline Stall QR, and Live Event Ledger](docs/assets/tab-showcase-4k.png)

---

## Table of contents

1. [TL;DR for judges](#1-tldr-for-judges)
2. [The problem](#2-the-problem)
3. [The idea](#3-the-idea)
4. [Value for each actor](#4-value-for-each-actor)
5. [Who it is for](#5-who-it-is-for)
6. [Why Solana](#6-why-solana)
7. [What we implemented](#7-what-we-implemented)
8. [Architecture](#8-architecture)
9. [On-chain program in detail](#9-on-chain-program-in-detail)
10. [Security model, threat model and known risks](#10-security-model-threat-model-and-known-risks)
11. [Business model and go-to-market](#11-business-model-and-go-to-market)
12. [How TAB compares](#12-how-tab-compares)
13. [Why TAB should win](#13-why-tab-should-win)
14. [Roadmap](#14-roadmap)
15. [Try it: demo walkthrough](#15-try-it-demo-walkthrough)
16. [Run it locally](#16-run-it-locally)
17. [Tests](#17-tests)
18. [Repository structure](#18-repository-structure)
19. [Team, process and pre-existing code](#19-team-process-and-pre-existing-code)

---

## 1. TL;DR for judges

- **What:** a prepaid "tab" for events where the money sits in a **Solana program vault**, not with the organizer. There is **no instruction that lets the organizer withdraw attendee balances** ([`programs/tab/src/lib.rs`](programs/tab/src/lib.rs) has exactly five instructions: `create_event`, `register_stall`, `open_tab`, `claim_vouchers`, `refund`).
- **Offline payments:** the attendee pays by showing a QR **voucher**: 108 bytes signed with Ed25519 by a key that lives on their phone. The stall checks the signature **locally, in airplane mode**, and settles later.
- **One transaction settles many payments:** a stall claims up to **4 vouchers from 4 different attendees in one transaction**, verified by Solana's native **Ed25519 precompile**, and the festival fee is split **in the same transaction**.
- **Automatic refunds:** after the event's `settle_ts`, **anyone** can trigger `refund`; the program pays `deposited − claimed_total` only to the attendee's own token account. Our dashboard has a one-click, gas-free "Refund all".
- **0 SOL for attendees:** a server-side sponsor pays transaction fees and account rent, behind a strict transaction allowlist. Attendees only hold USDC.
- **It is live:** deployed on devnet, app on Vercel with HTTPS, entrance QR + Solana Pay transaction request, order QRs that any phone camera opens in Phantom, live on-chain dashboard.
- **It is tested:** 13 Anchor integration tests (including every attack in our threat model), 139 app/API tests, shared Rust/TypeScript test vectors for the voucher bytes.
- **It is honest:** the one real limitation of offline payments (an attendee can over-spend across two offline stalls) is **bounded, capped, reported on-chain as a `Shortfall` event, shown on the dashboard**, and the fix (a local venue relay) is our next step.

---

## 2. The problem

Festivals, concerts, fairs and conferences run temporary economies: tens of thousands of people, hundreds of small vendors, two or three days, and terrible connectivity. Today they are paid with one of three things, and all of them hurt someone:

1. **Closed-loop cashless wristbands and prepaid cards.** The attendee loads money in advance, and **the organizer (or its payment provider) holds it**. Leftover balances come back late, through a claim form, sometimes with a fee, sometimes only within a deadline; unclaimed balances are commonly kept. The attendee has to trust the organizer with money that is still theirs.
2. **Card terminals.** Small local vendors pay card-processing fees and terminal costs, and the terminals need a network connection that disappears when a crowd fills the venue.
3. **Cash.** Slow lines, theft and change problems, no records, and nothing for the organizer to reconcile.

On top of that, **vendors wait to get paid.** In closed-loop systems the organizer collects every sale and settles with stalls after the event, so a taco stand finances the festival for days or weeks.

The root cause is the same in every case: **someone in the middle has to hold the money and has to be online**.

## 3. The idea

Remove the middleman's custody and remove the need to be online at the moment of payment.

1. **Deposit once (`open_tab`).** At the entrance the attendee scans a QR, which opens TAB inside Phantom, and deposits USDC into the event vault: an Associated Token Account owned by the **Event PDA**, so only the program can move it. The phone generates a local Ed25519 **spend key** and registers its public key in the tab. A sponsor pays the SOL fees, so the attendee needs **0 SOL**.
2. **Pay with a QR, even with no signal.** The stall shows an order QR ("8 USDC, Tacos Lupita"). The attendee confirms and shows a **voucher QR**: a 108-byte message saying "this tab has paid this stall a cumulative total of X", signed by the spend key. No wallet popup, no transaction, no network. The stall verifies the signature **offline** against the tab data it preloaded.
3. **Settle in one transaction (`claim_vouchers`).** When the stall is back online it submits the latest voucher of each tab. The program verifies every signature with the native Ed25519 precompile, pays the stall only the **new** amount, and sends the festival fee to the organizer **in the same transaction**.
4. **Leftovers return automatically (`refund`).** After `settle_ts`, anyone (the attendee, the organizer, a bot, our dashboard) calls `refund` and the program returns the remainder to the attendee's own token account. Nobody approves it and nobody can redirect it.

The festival is the story because it lands in ten seconds. The on-chain model (`Event`, `Stall`, `Tab`, `StallClaim`) is general: stadiums, concerts, conferences, fairs, cruises, campuses, any temporary economy with many payers, many payees and an end date.

---

## 4. Value for each actor

### Attendee

- **Custody-free:** the deposit sits in a program vault nobody holds a key to, not in the organizer's bank account ([`open_tab.rs`](programs/tab/src/instructions/open_tab.rs), [`refund.rs`](programs/tab/src/instructions/refund.rs)).
- **Leftovers come back by themselves**, to the attendee's own wallet, with no form, no fee and no deadline to miss.
- **0 SOL needed:** fees and rent are paid by the event's sponsor (`/api/sponsor`). The attendee only needs USDC, the asset they actually want to spend.
- **One signature with the wallet**, at deposit. Each purchase is a local signature with the spend key: no wallet popup, works with weak signal.
- **Clear consent:** each payment shows "Pay 8 USDC to Tacos Lupita" before signing, and every voucher is bound to one event, one stall and one tab, so it cannot be replayed elsewhere.
- **Bounded risk:** a lost phone loses the spend key, not the money; the remainder is refunded to the real wallet after the event.

### Stalls and local vendors

- **No crypto knowledge beyond a wallet.** The stall app is a web page: type the amount, show the QR, scan the voucher. The vendor receives USDC in their own wallet.
- **Paid directly by the program**, in the same transaction that verifies the vouchers, as soon as they reconnect. No waiting for the organizer to settle.
- **Works offline.** The stall page is cached by a service worker ([`app/public/sw.js`](app/public/sw.js)) and opens in airplane mode; vouchers are verified and stored locally ([`app/src/lib/stall/vouchers.ts`](app/src/lib/stall/vouchers.ts)) and claimed automatically on reconnect ([`app/src/lib/stall/claim.ts`](app/src/lib/stall/claim.ts)).
- **Low cost.** Claiming 4 vouchers is one transaction with one signature; on Solana the base fee is 5,000 lamports per signature ([Solana docs: fees](https://solana.com/docs/core/fees)). The only percentage the vendor pays is the festival fee they agreed to, which is public on-chain and capped at 10%.
- **Protected from over-spending:** each stall has an offline cap per customer (default 50 USDC, [`stall-store.ts`](app/src/lib/stall/stall-store.ts)), so the worst case is known in advance.

### Organizer

- **Earns its fee automatically and transparently:** `fee_bps` is fixed at `create_event` and split inside every `claim_vouchers` ([`claim_vouchers.rs`](programs/tab/src/instructions/claim_vouchers.rs)). No invoicing, no reconciliation.
- **No custody liability:** the organizer never holds attendee money, so there is nothing to refund, safeguard or explain later.
- **Live, verifiable ledger:** `/dashboard` reads every `Event`, `Stall`, `Tab` and `StallClaim` account, the vault balance and `Shortfall` events, and checks the custody invariant `vault balance == deposits − claims − refunds` ([`ledger.ts`](app/src/app/dashboard/ledger.ts)).
- **Simple onboarding:** one script creates the event, registers stalls and records every address ([`scripts/setup-devnet.ts`](scripts/setup-devnet.ts)); a printable entrance QR page is built in (`/dashboard/entrance-qr`).
- **Faster lines:** paying is two QR scans; no card terminal, no cash, no top-up booths.

---

## 5. Who it is for

**First users: people who already hold crypto and want to use it in real life.** Hackathons, Web3 conferences and crypto-friendly festivals are full of people with USDC on Solana and a Phantom wallet who still pay with cards at the venue. TAB gives them a reason to spend the stablecoin they already have, with better guarantees than the wristband: their money stays theirs until it is spent, and the remainder comes back by itself.

**The other side: local vendor adoption.** The stall does not need to understand blockchains. It needs a wallet address and a phone with a browser. It gets paid in USDC (a dollar stablecoin, which matters in Latin America, where we are based), directly, with a fee it can read on-chain. For many small vendors, this is the first time a crypto payment is easier than a card terminal, not harder.

**Organizers** of crypto-native events get a payment system that matches their audience's values (self-custody, transparency) without building anything.

---

## 6. Why Solana

TAB is not "a payments app that happens to be on a blockchain". The design depends on specific Solana features, and each one is used in the code:

| Solana feature | How TAB uses it | Where | Source |
| --- | --- | --- | --- |
| **Ed25519 precompile + instructions sysvar introspection** | Vouchers are signed by a browser key (`tweetnacl`). `claim_vouchers` reads the immediately preceding Ed25519 instruction from the instructions sysvar and checks inline offsets, the signer (`tab.spend_key`) and the exact 108-byte message. Several signatures are checked in **one** Ed25519 instruction. No custom on-chain cryptography. | [`programs/tab/src/ed25519.rs`](programs/tab/src/ed25519.rs), [`app/src/lib/program/ed25519.ts`](app/src/lib/program/ed25519.ts) | [Solana docs: precompiled programs](https://solana.com/docs/core/programs/precompiles) |
| **PDAs (program-owned accounts)** | The vault is the Associated Token Account of the Event PDA. No human has its private key; only the program's rules move funds. | [`state.rs`](programs/tab/src/state.rs), [`create_event.rs`](programs/tab/src/instructions/create_event.rs) | [Solana docs: PDAs](https://solana.com/docs/core/pda) |
| **Separate fee payer** | `open_tab` takes a separate `payer` for rent, and the transaction fee payer can be our sponsor, so attendees hold 0 SOL. | [`open_tab.rs`](programs/tab/src/instructions/open_tab.rs), [`api/sponsor/validate.ts`](app/src/app/api/sponsor/validate.ts) | [Solana docs: fees](https://solana.com/docs/core/fees) ("The transaction's fee payer pays, and that can be your app rather than your customer.") |
| **Low, flat per-signature fees** | Paying a stall costs nothing on-chain (it's an off-chain voucher); settling 4 payments is one transaction with one signer. Small purchases (a 3 USDC drink) make sense. | [`claim.ts`](app/src/lib/stall/claim.ts) | [Solana docs: fees](https://solana.com/docs/core/fees) (base fee 5,000 lamports per signature) |
| **Versioned transactions + Address Lookup Tables** | 4 vouchers do not fit in a legacy transaction (1,232-byte limit). With a v0 transaction and an ALT the batch of 4 is 1,194 bytes and about 49–52k compute units (measured in T07, below the 200k default). Falls back to 2-voucher legacy transactions automatically. | [`lookup-table.ts`](app/src/lib/program/lookup-table.ts), [`claim.ts`](app/src/lib/stall/claim.ts), [`docs/avances/2026-11-27.md`](docs/avances/2026-11-27.md) (T07) | [Solana docs: transactions](https://solana.com/docs/core/transactions), [Address Lookup Tables](https://solana.com/developers/guides/advanced/lookup-tables) |
| **Native USDC** | USDC on Solana is issued natively by Circle (an SPL token), so the same flow runs on mainnet with the real dollar stablecoin attendees already hold. On devnet we use our own test USDC mint so we control the faucet and guarantee no freeze authority. | [`scripts/setup-devnet.ts`](scripts/setup-devnet.ts) | [Circle: USDC on Solana](https://www.circle.com/multi-chain-usdc/solana) |
| **Solana Pay transaction requests** | `/api/solana-pay` implements the transaction request spec (GET label/icon, POST `{account}` → partially signed, sponsored `open_tab`). | [`app/src/app/api/solana-pay/`](app/src/app/api/solana-pay/) | [Solana Pay specification](https://solana.com/developers/docs/tools/solana-pay/specification/version1-1) |
| **Phantom universal links** | Entrance and order QRs are `https://phantom.com/ul/browse/...` links, so **any phone camera** opens TAB inside Phantom's browser, wallet already connected. | [`app/src/lib/qr-payloads.ts`](app/src/lib/qr-payloads.ts), [`solana-pay.ts`](app/src/app/api/solana-pay/solana-pay.ts) | [Phantom docs: browse deeplink](https://docs.phantom.com/phantom-deeplinks/other-methods/browse) |
| **Anchor** | Account validation (`has_one`, seeds, `token::authority`), checked arithmetic, IDL shared with the SDK and app. | [`programs/tab/`](programs/tab/), [`sdk/idl/`](sdk/idl/) | [Anchor docs](https://www.anchor-lang.com/docs) |

**Why not another chain or an L2?**

- The core trick, *verify an Ed25519 signature made by a browser key cheaply inside a program*, is a native, documented feature on Solana (the Ed25519 program). Ethereum has no Ed25519 precompile (the proposal, [EIP-665](https://eips.ethereum.org/EIPS/eip-665), is marked Stagnant, and the EIP itself notes that verifying Ed25519 in EVM bytecode has a very high gas cost), so the same design there would need expensive custom verification code or a different signature scheme.
- Separate fee payers are part of every Solana transaction, so gas-free UX for attendees needs no extra infrastructure (no relayer network or account-abstraction stack): one server key and an allowlist.
- Our users are already on Solana: Phantom on their phone and USDC in it. Solana Pay QRs and Phantom deep links are the payment rails the crypto-native audience already uses.
- We deliberately make no throughput or finality numbers part of the pitch: TAB's on-chain load is small by design (one deposit, a few batched claims and one refund per attendee). What matters is that each of those steps is cheap and that a stall sees its money arrive in its wallet as soon as the claim confirms.

### How TAB differs from Solana Foundation payment channels

The Solana Foundation's [payment-channels](https://github.com/solana-foundation/payment-channels) program ([announcement](https://solana.com/news/payment-channels-1-million-payments-per-second)) uses a similar primitive (cumulative Ed25519 vouchers verified via the Ed25519 precompile), built for AI agents paying APIs. Different shape, different use case:

| Dimension | Solana Foundation payment channels | TAB |
| --- | --- | --- |
| Topology | 1 payer → 1 payee per channel | 1 attendee deposit → any registered stall at the event |
| Use case | AI agents paying APIs per request (x402, MPP) | People paying stalls with QR, stall offline |
| Fee split | Optional merchant-side splits committed at `open`, paid on `distribute` | One event-wide `fee_bps` (≤ 10%), split inside `claim_vouchers` |
| Many payers in one transaction | `settleBatch` (ADR-004) proposed | Implemented: up to 4 tabs in one `claim_vouchers` |
| Refunds | `request_close` + grace period → `distribute` / `withdraw_payer` | Permissionless `refund` after `settle_ts`, only to `tab.owner` |
| Maturity | Mainnet, audited | Hackathon devnet prototype, not audited |

Full comparison with sources: [docs/pitch-faq.md](docs/pitch-faq.md).

---

## 7. What we implemented

Everything below is on `main` and deployed (program on devnet, app on Vercel).

### On-chain program (`programs/tab`, Rust + Anchor)

| Feature | Code |
| --- | --- |
| `create_event` with safety limits: `fee_bps ≤ 1000`, `end_ts < settle_ts`, `settle_ts − end_ts ≤ 7 days`, `end_ts ≤ now + 30 days`, mint without freeze authority | [`create_event.rs`](programs/tab/src/instructions/create_event.rs), [`constants.rs`](programs/tab/src/constants.rs) |
| `register_stall` (organizer only, name ≤ 32 bytes) | [`register_stall.rs`](programs/tab/src/instructions/register_stall.rs) |
| `open_tab` with a separate rent `payer` (sponsorable) and the attendee's `spend_key` | [`open_tab.rs`](programs/tab/src/instructions/open_tab.rs) |
| `claim_vouchers`: batch of vouchers, Ed25519 introspection, cumulative watermark per (tab, stall), balance cap, fee split, `Shortfall` event | [`claim_vouchers.rs`](programs/tab/src/instructions/claim_vouchers.rs), [`ed25519.rs`](programs/tab/src/ed25519.rs), [`events.rs`](programs/tab/src/events.rs) |
| `refund`: permissionless after `settle_ts`, once, only to the owner's token account | [`refund.rs`](programs/tab/src/instructions/refund.rs) |
| 108-byte voucher builder identical to the TypeScript one | [`voucher.rs`](programs/tab/src/voucher.rs), [`sdk/test-vectors.json`](sdk/test-vectors.json) |

### Shared SDK (`sdk/`, TypeScript)

Voucher encode/sign/verify ([`voucher.ts`](sdk/voucher.ts)), PDA helpers ([`pda.ts`](sdk/pda.ts)), the program IDL ([`sdk/idl/`](sdk/idl/)) and fixed test vectors that both Rust and TypeScript must reproduce byte for byte.

### Web app (`app/`, Next.js, mobile-first, deployed on Vercel)

| Route / module | What it does | Code |
| --- | --- | --- |
| `/` | Landing with the three roles | [`app/src/app/page.tsx`](app/src/app/page.tsx) |
| `/attendee` | Connect Phantom, get test USDC, deposit with 0 SOL, see balance, scan an order QR (or open its link), confirm, show the voucher QR | [`components/attendee/`](app/src/components/attendee/), [`lib/attendee/`](app/src/lib/attendee/) |
| `/stall` | Preload tabs, create order QR, scan and verify vouchers offline, offline cap per customer, automatic batch claim on reconnect (v0 + ALT, legacy fallback) | [`components/stall/`](app/src/components/stall/), [`lib/stall/`](app/src/lib/stall/) |
| Offline stall | Service worker that keeps `/stall` (and its camera scanner) available in airplane mode | [`app/public/sw.js`](app/public/sw.js) |
| `/dashboard` | Live on-chain ledger: vault check, deposits, sales and fees per stall, shortfalls, tabs; live countdown to `settle_ts`; one-click gas-free `Refund` / `Refund all` | [`app/src/app/dashboard/`](app/src/app/dashboard/) |
| `/dashboard/entrance-qr` | Printable entrance QR poster with amount presets and a custom amount | [`entrance-qr/`](app/src/app/dashboard/entrance-qr/) |
| `/api/faucet` | Mints 100 test USDC per request (1 per wallet per 10 min, 10 per IP per hour, refuses wallets holding ≥ 500) | [`api/faucet/faucet.ts`](app/src/app/api/faucet/faucet.ts) |
| `/api/sponsor` | Co-signs only allowlisted transactions (TAB `open_tab` / `refund` for this event, ATA creation for this mint, bounded compute budget), simulates first, caps sponsor spend at 0.005 SOL per transaction, rate-limited | [`api/sponsor/validate.ts`](app/src/app/api/sponsor/validate.ts), [`route.ts`](app/src/app/api/sponsor/route.ts) |
| `/api/solana-pay` | Solana Pay transaction request that returns a sponsored, partially signed `open_tab` (requires a distinct `spendKey`, amount ≤ 1,000 USDC) | [`api/solana-pay/`](app/src/app/api/solana-pay/) |
| Debug flags | `?debug=1` paste QR payloads instead of using the camera; `?offline=1` simulate airplane mode (blocks RPC) | [`lib/runtime-flags.ts`](app/src/lib/runtime-flags.ts) |

### Devnet tooling (`scripts/`)

One command creates the test USDC mint (no freeze authority), the event, two stalls (Tacos Lupita, Bar Central), demo wallets, funds the sponsor and writes every address to [`scripts/devnet.json`](scripts/devnet.json). A `--end-in-minutes` / `--settle-after-minutes` option creates a short event to demo refunds live.

---

## 8. Architecture

### Components

```mermaid
flowchart LR
    subgraph Phone_A["Attendee phone (Phantom in-app browser)"]
        A1["/attendee<br/>wallet signs once (deposit)"]
        A2["local Ed25519 spend key<br/>signs vouchers"]
    end
    subgraph Phone_S["Stall phone or laptop"]
        S1["/stall (works offline)<br/>service worker cache"]
        S2["local voucher store<br/>latest voucher per tab"]
    end
    subgraph Vercel["Next.js on Vercel"]
        F["/api/faucet<br/>test USDC"]
        SP["/api/sponsor<br/>allowlisted fee payer"]
        PAY["/api/solana-pay<br/>transaction request"]
        D["/dashboard<br/>live ledger + refunds"]
    end
    subgraph Solana["Solana devnet"]
        P["TAB program<br/>DCBHdiSr...MQZV"]
        V["Event vault<br/>ATA owned by Event PDA"]
        ED["Ed25519 precompile"]
    end
    O["Organizer wallet<br/>receives fee only"]

    A1 -- "open_tab (sponsored)" --> SP
    PAY -- "partially signed open_tab" --> A1
    SP -- "fee + rent" --> P
    F -- "mint test USDC" --> A1
    A2 -- "voucher QR (offline)" --> S1
    S1 --> S2
    S2 -- "claim_vouchers batch" --> P
    ED -. "verified signatures" .-> P
    P -- "USDC" --> V
    V -- "pay − fee" --> S1
    V -- "fee" --> O
    V -- "refund leftover" --> A1
    P -. "accounts + Shortfall logs" .-> D
```

### Full flow

```mermaid
sequenceDiagram
    autonumber
    participant A as Attendee (Phantom)
    participant App as TAB app / API
    participant S as Stall (/stall)
    participant P as TAB program
    participant V as Event vault (PDA-owned)
    participant O as Organizer

    Note over A,App: Entrance (online)
    A->>App: Scan entrance QR (Phantom browse link)
    A->>App: POST /api/faucet (devnet only)
    App-->>A: 100 test USDC
    A->>A: Generate local spend key
    A->>App: open_tab(amount, spend_key) signed by wallet
    App->>App: /api/sponsor validates allowlist, simulates, co-signs as fee payer
    App->>P: send transaction
    P->>V: transfer amount (attendee keeps 0 SOL)

    Note over S: Stall preloads open tabs, then may go offline
    S->>A: Order QR "8 USDC, Tacos Lupita"
    A->>A: Confirm, sign voucher (event, stall, tab, cumulative)
    A->>S: Voucher QR
    S->>S: Verify Ed25519 signature offline, check balance and offline cap, keep latest

    Note over S,P: Reconnect
    S->>P: [Ed25519 ix with N signatures] + claim_vouchers(N entries)
    P->>P: Introspect previous ix, check offsets, signer, exact bytes
    P->>V: pay = min(new, deposited − claimed_total)
    V->>S: pay − fee
    V->>O: fee = floor(pay × fee_bps / 10000)
    P-->>App: Shortfall event if pay < new

    Note over A,P: After settle_ts
    App->>P: refund() (anyone, sponsored from /dashboard)
    P->>V: deposited − claimed_total
    V->>A: leftover to owner's token account
```

---

## 9. On-chain program in detail

### Accounts

| Account | PDA seeds | Fields |
| --- | --- | --- |
| `Event` | `["event", organizer, event_id (u64 LE)]` | `organizer`, `event_id`, `mint`, `vault`, `fee_bps` (≤ 1000), `end_ts`, `settle_ts`, `bump` |
| Vault | Associated Token Account of `mint` owned by the `Event` PDA | All attendee deposits |
| `Stall` | `["stall", event, wallet]` | `event`, `wallet`, `name` (≤ 32 bytes), `active`, `bump` |
| `Tab` | `["tab", event, owner]` | `event`, `owner`, `spend_key`, `deposited`, `claimed_total`, `refunded`, `bump` |
| `StallClaim` | `["claim", tab, stall]` | `claimed_cumulative`, `bump` |

There is a single fee source: `Event.fee_bps`. There is no per-stall percentage.

### Instructions

| Instruction | Signer | Rules |
| --- | --- | --- |
| `create_event(event_id, fee_bps, end_ts, settle_ts)` | organizer | `fee_bps ≤ 1000`; `end_ts < settle_ts`; `settle_ts − end_ts ≤ 7 days`; `end_ts ≤ now + 30 days`; the mint must have **no freeze authority** (otherwise the vault could be frozen) |
| `register_stall(name)` | organizer | name ≤ 32 bytes |
| `open_tab(amount, spend_key)` | attendee wallet (`owner`) + `payer` (may be the sponsor) | `amount > 0`; only before `settle_ts`; one tab per (event, owner) |
| `claim_vouchers(entries)` | stall wallet (active stall) | only before `settle_ts`; all checks below |
| `refund()` | anyone | only at or after `settle_ts`; once; pays `deposited − claimed_total` to a token account whose authority is `tab.owner` |

**There is no instruction that lets the organizer withdraw from the vault.** The program has exactly two outgoing transfers: `claim_vouchers` (stall payout and organizer fee, both computed from attendee-signed vouchers) and `refund` (to the tab owner).

### `claim_vouchers` checks (all enforced)

For each voucher *i* in the batch:

1. The Ed25519 program instruction is the one **immediately before** `claim_vouchers` (read from the instructions sysvar); `claim_vouchers` cannot be called through CPI.
2. Every offset's instruction index is `u16::MAX`: signature, public key and message are inside that same Ed25519 instruction.
3. The signing public key equals `tab.spend_key`.
4. The signed message equals, byte for byte, the voucher the program rebuilds from (event, stall, tab, cumulative).
5. Signature *i* corresponds to voucher *i*; the count matches; a tab cannot appear twice in one batch.
6. The tab belongs to this event and is not refunded; the `StallClaim` address is the expected PDA.
7. `new = cumulative − claimed_cumulative` must be `> 0` (no replays, no lower vouchers).
8. `pay = min(new, deposited − claimed_total)`; `fee = floor(pay × fee_bps / 10,000)`; the stall gets `pay − fee`, the organizer gets `fee`.
9. If `pay < new`, emit `Shortfall { tab, stall, missing: new − pay }`.
10. All arithmetic is checked; overflow is an error.

### Voucher format (frozen, [`docs/voucher-spec.md`](docs/voucher-spec.md))

| Offset | Size | Field |
| ---: | ---: | --- |
| 0 | 4 | ASCII `TAB1` |
| 4 | 32 | Event public key |
| 36 | 32 | Stall PDA |
| 68 | 32 | Tab PDA |
| 100 | 8 | `cumulative_amount`, u64 little-endian, base units (6 decimals) |

No nonce: the cumulative amount per (tab, stall) only grows, and the stall keeps only the latest voucher per tab. A voucher is useless at another stall, another event or another tab. QR payloads (voucher and order) are JSON with amounts as decimal strings; the order QR is wrapped in a Phantom browse link so any camera opens it.

### Event limits (T07)

- The mint must have **no freeze authority**, so nobody can freeze the vault.
- `end_ts` must be **at most 30 days** from creation (catches millisecond-timestamp typos).
- `settle_ts` must be **at most 7 days after** `end_ts`, so refunds can't be delayed indefinitely.
- **Claims on refunded tabs are rejected**, and claims after `settle_ts` are rejected.

---

## 10. Security model, threat model and known risks

| Threat | Mitigation | Status |
| --- | --- | --- |
| Organizer runs away with deposits | No withdraw instruction; vault owned by a PDA; integration test asserts the IDL exposes no organizer withdrawal | Enforced on-chain |
| Organizer delays refunds forever | `settle_ts ≤ end_ts + 7 days`, `end_ts ≤ now + 30 days`; refund is permissionless | Enforced on-chain |
| Vault frozen by mint authority | Mints with a freeze authority are rejected at `create_event` | Enforced on-chain |
| Forged or tampered voucher | Ed25519 precompile + exact byte match + signer = `tab.spend_key` | Enforced on-chain, tested |
| Voucher replayed at another stall or event | Voucher binds event, stall PDA and tab PDA | Enforced on-chain, tested |
| Same voucher claimed twice / lower voucher | Cumulative watermark per (tab, stall); `new > 0` | Enforced on-chain, tested |
| Ed25519 instruction pointing at other data | Offsets must be inline (`u16::MAX`); instruction must be immediately before; no CPI | Enforced on-chain, tested |
| Vault pays more than was deposited | `pay = min(new, remaining)`; excess reported as `Shortfall` | Enforced on-chain, tested |
| Refund stolen by the caller | Destination token account authority must be `tab.owner` | Enforced on-chain |
| Sponsor key drained | Strict instruction allowlist, simulation before signing, ≤ 0.005 SOL per transaction, rate limits | Server-side, 14 tests (11 rejection cases) |
| Faucet abuse | Devnet only; per-wallet and per-IP limits; balance ceiling | Server-side, tested |

**Known risks, stated honestly**

1. **Bounded offline double-spend across stalls.** While offline, two stalls cannot see each other's vouchers, so an attendee could sign vouchers to both for more than their deposit. On-chain the vault never pays more than the deposit, and the unpaid part is emitted as `Shortfall` and shown on `/dashboard`. Each stall caps unclaimed offline value per customer (default 50 USDC), so the maximum loss per tab is known in advance: `N stalls × offline cap − deposit`. The fix, a local venue relay where stalls share the latest cumulative per tab over Wi-Fi with no internet (T09), is our first roadmap item.
2. **Lost phone.** The spend key lives on the phone. The money is safe in the vault and refunds only to the owner's wallet, but a finder could spend the remaining balance (within stall caps) until the event ends. Spend-key rotation/freeze by the wallet is on the roadmap.
3. **The organizer chooses `settle_ts`** at creation (bounded by the limits above); the app should show it before depositing.
4. **Unaudited hackathon prototype on devnet.** The upgrade authority is still the deployer wallet during the hackathon; for production it would be set to final or moved to a multisig. `Tab` and `StallClaim` rent is not reclaimed yet.
5. **Sponsor rate limits are per server instance**; the hard limits are the on-chain ones (one tab per event and owner) and the per-transaction spend cap.

The full review is in [`docs/avances/2026-11-27.md`](docs/avances/2026-11-27.md) (T06 security review and the T07 follow-up).

---

## 11. Business model and go-to-market

### How money flows (implemented)

- Every stall payout pays the event's `fee_bps` (5% in the demo event, at most 10% by program rule) to the **organizer's** token account, inside the same `claim_vouchers` transaction. The fee is public, fixed at event creation, and cannot be changed afterwards.
- The attendee pays nothing extra; leftover money returns in full.
- The sponsor pays the network costs of deposits and refunds. In our devnet run one sponsored deposit cost the sponsor **0.00128 SOL including the `Tab` account rent** (see the T22 entry in [`docs/avances/2026-11-28.md`](docs/avances/2026-11-28.md)); most of that is rent, which is recoverable once account closing is added.

### How TAB earns (plan)

- **Platform share of the event fee.** The organizer already earns a percentage of sales on-chain. TAB's revenue is a share of that fee: either the organizer pays a SaaS fee per event, or (roadmap) a second on-chain fee recipient for the platform, split in the same claim transaction.
- **Per-event setup and hardware packages** for larger organizers (printed entrance QRs, stall phones or POS devices, venue relay box).
- **Float stays with users.** Unlike closed-loop wristband providers, TAB does not monetize unspent balances or float. That is a deliberate trust advantage, not a missed revenue line.

### Costs

Hosting (Vercel), RPC provider, sponsor SOL for fees and rent, and support during events. There is no card-network fee, no payment-terminal rental and no cash handling.

### Go-to-market

1. **Crypto-native events in Latin America first:** hackathons, Web3 conferences and community meetups, where attendees already hold USDC on Solana and organizers want to showcase on-chain payments. Small vendor counts, high tolerance for new tools, built-in demo audience.
2. **Crypto-friendly festivals and local fairs:** the same flow, with vendors onboarded by the organizer (a wallet and a phone is all they need).
3. **Bigger events:** stadiums, concerts, cruises; requires the venue relay (T09), NFC, and fiat on-ramps for attendees without crypto.

---

## 12. How TAB compares

| | Closed-loop cashless wristbands / prepaid cards | Card terminals | Cash | Generic crypto payments (wallet-to-wallet / Solana Pay transfer) | **TAB** |
| --- | --- | --- | --- | --- | --- |
| Who holds the attendee's money | Organizer or its provider | Bank / card network | The attendee (physically) | The attendee | **A program vault nobody controls** |
| Leftover balance | Refund on request, may be late, may have fees or deadlines | n/a | n/a | n/a | **Returned automatically to the wallet** |
| Works without internet at the stall | Often yes (closed system) | Usually no | Yes | No (each payment is an on-chain transaction) | **Yes (signed vouchers)** |
| Vendor gets paid | After the event, by the organizer | Days (bank settlement) | Immediately | Immediately | **On reconnect, directly by the program** |
| Fees | Set by provider/organizer, often opaque | Card processing + terminal | Handling, risk | Network fee per payment; attendee needs SOL | **One public on-chain `fee_bps`; attendee needs 0 SOL** |
| Transparency | Private ledger | Private | None | Public transfers | **Public ledger + live dashboard + custody invariant** |
| Double-spend risk | Controlled by the closed system | Low | Counterfeits | None (online) | **Bounded by caps, reported on-chain** |

---

## 13. Why TAB should win

- **Innovation:** one deposit that pays any stall at the event, **offline**, with on-chain settlement, fee split and automatic refund. Not a wallet-to-wallet transfer with a QR on top.
- **Technical depth:** multi-signature Ed25519 instruction introspection with every offset and byte checked; cumulative vouchers with per-(tab, stall) watermarks; balance caps with an on-chain `Shortfall` event; v0 transactions with Address Lookup Tables to fit 4 vouchers in 1,194 bytes; a hardened fee-payer sponsor with an allowlist and simulation.
- **Real Solana usage:** the design needs Solana-native features (Ed25519 precompile, PDAs, fee payer, ALTs, Solana Pay, USDC SPL token), each linked to code above.
- **Completeness:** program, SDK, three app views, three API routes, offline service worker, entrance QR, dashboard with refunds, setup scripts, all deployed and documented.
- **Working live demo:** https://tab-solana.vercel.app on devnet. A fresh wallet with 0 SOL gets test USDC, deposits gas-free and pays a stall.
- **UX:** attendees never need SOL and sign with their wallet once; any phone camera opens the QRs in Phantom; stalls need no crypto knowledge.
- **Security and honesty:** 13 integration tests covering every attack in our threat model, a written security review, and known risks stated with their bounds.
- **Impact:** real money for real local vendors, faster payouts, and an end to "the festival kept my balance". It is a credible path for crypto holders to spend stablecoins in the physical world.

---

## 14. Roadmap

1. **Local venue relay (T09, next step).** A lightweight WebSocket server on the venue's local Wi-Fi (no internet needed) where stalls publish the latest cumulative per tab, so stall B rejects a voucher that would exceed the tab's remaining balance. This closes the offline double-spend gap. The `relay/` folder is reserved for it.
2. **Mainnet with real USDC**, after an external audit, with the program upgrade authority made final or moved to a multisig.
3. **Organizer onboarding:** a self-serve web flow to create events, register stalls and print QRs (today this is a script).
4. **Platform fee recipient** on-chain, split alongside the organizer fee.
5. **Spend-key rotation and freeze** signed by the owner's wallet, for lost phones.
6. **Rent reclamation:** close `Tab` and `StallClaim` accounts after refund and return the rent.
7. **Top-ups** for an existing tab, and **32-byte hash vouchers** for more vouchers per transaction.
8. **POS and NFC:** dedicated stall devices, NFC wristbands or cards that sign vouchers, Android Mobile Wallet Adapter.
9. **Analytics for organizers:** sales by stall and hour, peak times, average ticket, exportable reports.
10. **Fiat on-ramp at the entrance** so attendees without crypto can join.

---

## 15. Try it: demo walkthrough

You need two devices: the **attendee** (a phone with Phantom set to Solana Devnet: Settings → Developer settings → Testnet mode → Solana Devnet) and the **stall** (a second phone, or a laptop with a webcam). The stall wallet must be a registered stall of the demo event.

1. **Entrance:** open https://tab-solana.vercel.app/dashboard/entrance-qr and scan the QR with the attendee phone's camera. It opens `/attendee` inside Phantom.
2. **Get test USDC:** tap "Get test USDC" (100 test USDC from `/api/faucet`).
3. **Deposit:** deposit, e.g. 50 USDC. Phantom signs once; the sponsor pays the fee and rent; the attendee keeps 0 SOL.
4. **Stall:** open `/stall` with the stall wallet. It preloads open tabs. Optionally switch the stall to **airplane mode** now: this is the offline moment.
5. **Order:** the stall types the amount and shows the order QR. The attendee scans it and sees "Pay 8 USDC to Tacos Lupita", confirms, and shows the **voucher QR**.
6. **Verify offline:** the stall scans the voucher. The signature, balance and offline cap are checked on the device, with no network.
7. **Claim:** reconnect the stall. It claims automatically (or press "Claim now"). Open the transaction in the explorer: the stall payout and the organizer fee are in the same transaction.
8. **Dashboard:** `/dashboard` shows deposits, sales per stall, fees, shortfalls and the vault check. After `settle_ts`, press **Refund all · 0 SOL** and the leftover returns to the attendee's wallet.

**No good camera?** Append `?debug=1` to paste QR payloads as text. `?offline=1` simulates airplane mode by blocking RPC calls. A shot-by-shot video script is in [`docs/demo-script.md`](docs/demo-script.md).

---

## 16. Run it locally

### Prerequisites

- Node.js 22+ and `pnpm`
- To build or test the program: Rust (pinned in [`rust-toolchain.toml`](rust-toolchain.toml)), Solana CLI, Anchor 1.2.2 (pinned in [`Anchor.toml`](Anchor.toml))

### Web app against devnet

```bash
cp .env.example app/.env.local
# fill NEXT_PUBLIC_MINT and NEXT_PUBLIC_EVENT from scripts/devnet.json
pnpm --dir sdk install
pnpm --dir app install
pnpm --dir app dev     # http://localhost:3000
```

### Environment variables

| Name | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLUSTER` | public | `devnet` |
| `NEXT_PUBLIC_RPC_URL` | public | RPC endpoint (default `https://api.devnet.solana.com`) |
| `NEXT_PUBLIC_PROGRAM_ID` | public | TAB program ID |
| `NEXT_PUBLIC_MINT` | public | Test USDC mint from `scripts/devnet.json` |
| `NEXT_PUBLIC_EVENT` | public | Event account from `scripts/devnet.json` |
| `RPC_URL` | server, optional | RPC for the API routes |
| `FAUCET_MINT_AUTHORITY_KEYPAIR` | **server secret** | Mint authority for `/api/faucet` |
| `SPONSOR_FEE_PAYER_KEYPAIR` | **server secret** | Fee payer for `/api/sponsor` and `/api/solana-pay` |

Secrets live only in `app/.env.local` and in the Vercel project settings, never in git. Without the two secrets the corresponding API routes answer 503 and deposits fall back to the attendee paying the fee.

### Fresh devnet event (optional)

```bash
pnpm --dir scripts install
pnpm --dir scripts setup-devnet
# short event to demo refunds live:
pnpm --dir scripts setup-devnet --end-in-minutes 5 --settle-after-minutes 2
```

---

## 17. Tests

```bash
cargo test -p tab --lib          # Rust unit tests
pnpm --dir sdk test              # SDK tests
pnpm --dir app test              # app + API tests (Vitest)
anchor build && pnpm --dir tests install && anchor test   # integration, local validator
```

| Suite | Result | Last run |
| --- | --- | --- |
| Rust unit (`programs/tab`): voucher vectors, Ed25519 instruction parsing | **5 passed** | Nov 28, 2026, on `main` |
| SDK (`sdk/test/`): PDA seeds, vault derivation, u64 LE, 108-byte vectors, signatures | **7 passed** | Nov 28, 2026, on `main` |
| App + API (`app/src/**/*.test.ts`): payments, offline voucher acceptance, 4-voucher v0 + ALT claim (1,194 bytes), service worker, faucet, sponsor allowlist (14 tests, 11 rejections), Solana Pay, dashboard ledger and refunds | **139 passed (26 files)** | Nov 28, 2026, on `main` |
| Anchor integration (`tests/tab.ts`) on a local validator | **13 passing** | T04 run, logged in [`docs/avances/2026-11-27.md`](docs/avances/2026-11-27.md) |

Integration tests (`tests/tab.ts`):

- **Happy path:** opens 50, claims 20 across two stalls, splits fees and refunds 30; rejects refund before `settle_ts`.
- **Signatures and vouchers:** accepts a voucher signed in JavaScript; rejects another key; rejects another stall or event; rejects non-inline Ed25519 offsets; rejects a message that differs byte for byte; rejects a claim without the immediately preceding Ed25519 instruction.
- **Amounts and double spending:** rejects the same voucher twice and a lower cumulative; caps the second stall at the remaining balance and emits `Shortfall { missing: 20 }`; rounds every fee down without creating or losing base units.
- **Closing and custody:** rejects claims after `settle_ts`; the IDL exposes no organizer withdrawal instruction.

The `create_event` limits (T07) were also verified on a local validator: 9 scenarios plus regressions, logged in [`docs/avances/2026-11-27.md`](docs/avances/2026-11-27.md).

---

## 18. Repository structure

```text
programs/tab/src/     Anchor program (Rust)
  lib.rs              entry points only (5 instructions, no organizer withdraw)
  state.rs            Event, Stall, Tab, StallClaim
  instructions/       one file per instruction
  ed25519.rs          Ed25519 instruction introspection
  voucher.rs          108-byte voucher (matches docs/voucher-spec.md)
  events.rs           Shortfall event
  constants.rs        seeds and limits
sdk/                  shared TypeScript: voucher, PDAs, IDL, test vectors
tests/                Anchor integration suite (TypeScript)
app/                  Next.js app: /, /attendee, /stall, /dashboard, /api/{faucet,sponsor,solana-pay}
app/public/sw.js      service worker (offline stall)
scripts/              devnet setup -> scripts/devnet.json
relay/                reserved for the T09 local venue relay (roadmap)
docs/                 plan, voucher spec, pitch FAQ, demo script, daily logs (docs/avances/)
AGENTS.md             task board and rules for humans and AI agents
```

---

## 19. Team, process and pre-existing code

| Person | GitHub | Role |
| --- | --- | --- |
| Esteban Brenes Montoya | [@Psybre](https://github.com/Psybre) | Lead / PM. Solana program, SDK, tests, devnet deploy and setup script, security review, faucet and sponsor APIs, QR link fixes, integration |
| Marcell | [@marcell6449](https://github.com/marcell6449) | Frontend: attendee and stall views, QR flows, offline service worker, Vercel deploy |
| Santino | [@santinofuentesAI](https://github.com/santinofuentesAI) | Live dashboard and refunds, Solana Pay transaction request and entrance QR, UI redesign, browser QA, README v1, pitch |

**Process.** Every task, owner and dependency is in [`AGENTS.md`](AGENTS.md); every finished task has a dated entry (branch, commits, what was verified) in [`docs/avances/`](docs/avances/). Each person worked on their own branches and merged into `main`. The team used AI coding assistants as tools; every commit is authored by the human who did the work.

**Pre-existing code:** none. All program, SDK, script, test and app code was written during the hackathon (Nov 27–29, 2026) on top of standard open-source dependencies (Anchor, `@solana/web3.js`, `@solana/spl-token`, Solana Wallet Adapter, Next.js, Tailwind CSS, `tweetnacl`, `qr-scanner`, `qrcode.react`).

**License:** [MIT](LICENSE). Copyright (c) 2026 Esteban Josué Brenes Montoya and TAB contributors.
