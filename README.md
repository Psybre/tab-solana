# TAB — Custody-Free Prepaid Payments for Events

> **Nobody holds anyone else's money.** Deposit USDC once into a Solana vault nobody can touch, pay festival stalls offline with signed QR vouchers, settle in batches with automatic fee splits, and get your leftover balance back automatically after the event.

Built for the **Dev3pack 2026 Solana Hackathon** (Nov 27–29, 2026).

- **Live App (Devnet):** https://tab-solana.vercel.app
- **Solana Program ID (Devnet):** [`DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV`](https://explorer.solana.com/address/DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV?cluster=devnet)
- **Active Demo Event (Devnet):** [`ABnPYSivsHT7GovHUe19RUQf1HTNKm9pKuLSRdfGkk95`](https://explorer.solana.com/address/ABnPYSivsHT7GovHUe19RUQf1HTNKm9pKuLSRdfGkk95?cluster=devnet)

---

## 1. The Problem

In traditional festival cashless systems (wristbands and prepaid cards):

1. **Organizer custody:** Attendees hand their prepaid balance to the organizer. Leftovers come back late, with administrative fees, or are forfeited if unclaimed before a deadline.
2. **Delayed vendor payouts:** Food and drink stalls wait days or weeks after the event for the organizer to settle their sales.
3. **Network blackouts:** With thousands of attendees in one venue, cellular signal drops and online payment terminals stall.

## 2. The Solution

TAB replaces organizer custody with a Solana Anchor program (`programs/tab`) that holds all event deposits in a Program Derived Address (PDA) vault. **There is no instruction that lets the organizer withdraw attendee balances.**

1. **Deposit once (`open_tab`):** The attendee connects Phantom (or scans an entrance QR) and deposits test USDC into the event vault. A server-side fee payer (`/api/sponsor`) covers SOL fees and rent so attendees need **0 SOL**. A local Ed25519 *spend key* is generated in the browser.
2. **Pay offline with QR vouchers:** The stall displays an order QR (`stall + amount`). The attendee scans it, confirms *"Pay 8 USDC to Tacos Lupita"*, and shows a 108-byte cumulative voucher signed by the local spend key (no wallet popups, no internet). The stall verifies the Ed25519 signature locally in airplane mode and keeps only the latest cumulative voucher per tab.
3. **Batch settlement (`claim_vouchers`):** When the stall reconnects, it submits up to **4 vouchers in a single v0 transaction** (using an Address Lookup Table). The program verifies every signature via Solana's native Ed25519 precompile, pays only the new delta to the stall wallet, and splits the event fee (`fee_bps`) to the organizer in the same transaction.
4. **Permissionless refund (`refund`):** Once `settle_ts` passes, anyone can call `refund` for any tab. The program returns `deposited - claimed_total` strictly to `tab.owner`'s token account.

We start with festivals as a concrete, 10-second story; the on-chain primitives (`Event`, `Stall`, `Tab`, `StallClaim`) apply equally to stadiums, concerts, fairs, and cruises.

---

## 3. Architecture

```mermaid
flowchart LR
    A["Attendee<br/>Phantom: deposit once<br/>Local spend_key: QR vouchers"]
    S["Stall POS<br/>Verifies Ed25519 offline<br/>Stores latest voucher per tab"]
    P["TAB Program (Solana Devnet)<br/>Event Vault PDA<br/>No organizer withdraw"]
    O["Organizer<br/>Receives fee_bps only on claim"]
    F["Fee Payer API (/api/sponsor)<br/>Co-signs open_tab / refund<br/>Attendee needs 0 SOL"]
    D["Live Dashboard (/dashboard)<br/>Reads Event, Vault, Stalls,<br/>Tabs, StallClaims & Shortfalls"]

    A -- "1. open_tab (USDC)" --> P
    F -- "pays SOL fees & rent" --> P
    A -- "2. 108B signed voucher (QR, offline)" --> S
    S -- "3. claim_vouchers (batch up to 4)" --> P
    P -- "net payout (pay - fee)" --> S
    P -- "event fee (floor(pay * fee_bps / 10_000))" --> O
    P -- "4. refund (deposited - claimed_total)" --> A
    P -. "on-chain accounts & logs" .-> D
```

### On-Chain Accounts & Frozen Voucher Format

| Account | PDA Seeds | Key Fields |
| --- | --- | --- |
| `Event` | `["event", organizer, event_id(u64 le)]` | `organizer`, `event_id`, `mint`, `vault`, `fee_bps` (≤ 1000), `end_ts`, `settle_ts`, `bump` |
| `Vault` | Associated Token Account of `mint` owned by `Event` PDA | Holds all attendee deposits |
| `Stall` | `["stall", event, wallet]` | `event`, `wallet`, `name` (≤ 32 bytes), `active`, `bump` |
| `Tab` | `["tab", event, owner]` | `event`, `owner`, `spend_key`, `deposited`, `claimed_total`, `refunded`, `bump` |
| `StallClaim` | `["claim", tab, stall]` | `claimed_cumulative`, `bump` |

**Frozen 108-byte voucher (`docs/voucher-spec.md`):**
`TAB1` (4B) · `event` (32B) · `stall` (32B) · `tab` (32B) · `cumulative_amount` (8B `u64` LE).
Both `sdk/voucher.ts` and `programs/tab/src/voucher.rs` are verified against identical fixed test vectors in `sdk/test-vectors.json`.

### Why Solana?

- **Native Ed25519 precompile:** `claim_vouchers` introspects the immediately preceding Ed25519 instruction (`programs/tab/src/ed25519.rs`), enforcing inline offsets (`u16::MAX`), exact pubkey match (`tab.spend_key`), and byte-for-byte message match without custom on-chain cryptography ([Solana Precompiles Docs](https://solana.com/docs/core/programs/precompiles)).
- **PDA custody:** The `Event` PDA owns the USDC vault; no human holds the private key to the vault.
- **Native fee payer separation:** `open_tab` accepts a separate `payer` account, letting `/api/sponsor` pay transaction fees and Tab rent with strict allowlist validation (`app/src/app/api/sponsor/validate.ts`).
- **Batch settlement with ALTs:** Up to 4 vouchers from distinct tabs settle in one v0 transaction (`1,194 bytes`, ~51k CU) with an Address Lookup Table, falling back automatically to 2-voucher legacy transactions if needed.

### How TAB Differs from Solana Foundation Payment Channels

The Solana Foundation's [payment-channels](https://github.com/solana-foundation/payment-channels) program ([announcement](https://solana.com/news/payment-channels-1-million-payments-per-second)) uses the same underlying primitive (cumulative Ed25519 vouchers verified via the Ed25519 precompile), built for AI agents paying APIs (x402 / MPP). Key differences:

| Dimension | Solana Foundation Payment Channels | TAB |
| --- | --- | --- |
| **Topology** | 1 payer → 1 payee per channel | 1 attendee deposit → any registered stall at the event |
| **Use case** | AI agents paying APIs per token/request | Humans paying stalls offline at festivals via QR |
| **Fee split** | Optional merchant-side splits committed at `open`, paid on `distribute` | Single event-wide `fee_bps` (≤ 10%), split inline inside `claim_vouchers` |
| **Multi-payer batching** | `settleBatch` (ADR-004) proposed in README | Implemented: up to 4 tabs settled in one `claim_vouchers` v0 transaction |
| **Refunds** | `request_close` + grace period → `distribute` / `withdraw_payer` | Permissionless `refund` after `settle_ts`, strictly to `tab.owner` |
| **Status** | Live on mainnet, audited | Hackathon devnet prototype, **not audited** |

See [docs/pitch-faq.md](docs/pitch-faq.md) for full details and source citations.

---

## 4. Devnet Deployment

All live demo addresses are recorded in [`scripts/devnet.json`](scripts/devnet.json):

- **Program ID:** [`DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV`](https://explorer.solana.com/address/DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV?cluster=devnet)
- **Test USDC Mint (6 decimals, no freeze authority):** [`4tNqQTk1gWkqzZy6D4cwuNbs52G4XCMDi6c2so5ncNus`](https://explorer.solana.com/address/4tNqQTk1gWkqzZy6D4cwuNbs52G4XCMDi6c2so5ncNus?cluster=devnet)
- **Demo Event:** [`ABnPYSivsHT7GovHUe19RUQf1HTNKm9pKuLSRdfGkk95`](https://explorer.solana.com/address/ABnPYSivsHT7GovHUe19RUQf1HTNKm9pKuLSRdfGkk95?cluster=devnet) (`500 bps` / 5% fee)
- **Event Vault:** [`5CYbjrn7qgQphtBRJkacYb7LPERUaMKX1d62JLTn8dPn`](https://explorer.solana.com/address/5CYbjrn7qgQphtBRJkacYb7LPERUaMKX1d62JLTn8dPn?cluster=devnet)
- **Registered Stalls:** `Tacos Lupita` (`3xxR7FJeLADJfbSchk1gMyga6KAC6BMV6xxjtztiPqTX`), `Bar Central` (`2xL2c5XssyU49Rso4eyBvjJR369oXqHVi82ehLmbDCTf`)

---

## 5. Repository Structure

```text
programs/tab/       Anchor program in Rust (create_event, register_stall, open_tab, claim_vouchers, refund)
sdk/                Shared TypeScript SDK: voucher encode/sign/verify, PDA helpers, IDL, shared test vectors
tests/              Anchor integration test suite (TypeScript)
app/                Next.js mobile-first web app (/attendee, /stall, /dashboard, /api/faucet, /api/sponsor)
scripts/            One-command devnet setup (mint, event, stalls, demo wallets -> scripts/devnet.json)
docs/               Project plan, frozen voucher spec, pitch FAQ, and daily progress logs (docs/avances/)
```

---

## 6. How to Run Locally

### Prerequisites

- Node.js 22+ and `pnpm`
- For building/testing the Solana program: Rust toolchain (pinned in `rust-toolchain.toml`), Solana CLI, and Anchor (`1.2.2` pinned in `Anchor.toml`)

### 1. Run the Web App against Devnet

```bash
cp .env.example app/.env.local
```

Set `NEXT_PUBLIC_EVENT` and `NEXT_PUBLIC_MINT` in `app/.env.local` using the values from `scripts/devnet.json` (add `FAUCET_MINT_AUTHORITY_KEYPAIR` and `SPONSOR_FEE_PAYER_KEYPAIR` if you want local `/api/faucet` and `/api/sponsor` routes).

```bash
pnpm --dir sdk install
pnpm --dir app install
pnpm --dir app dev
```

Open `http://localhost:3000`:
- `/attendee` — connect Phantom, request test USDC, deposit (0 SOL), scan order QR, show voucher QR
- `/stall` — preload open tabs, generate order QR, verify vouchers offline, batch claim on reconnect
- `/dashboard` — live on-chain ledger (vault verification, stall sales, fees, shortfalls, attendee tabs)

**Testing helpers:** append `?debug=1` to paste QR payloads without a camera, and `?offline=1` to simulate airplane mode (blocks all HTTP RPC calls).

### 2. Provision a Fresh Devnet Demo Event (Optional)

```bash
pnpm --dir scripts install
pnpm --dir scripts setup-devnet
# For a short-lived event to demo refunds:
pnpm --dir scripts setup-devnet --end-in-minutes 5 --settle-after-minutes 2
```

### 3. Run All Test Suites

```bash
# Rust unit tests (voucher vectors & Ed25519 parser)
cargo test -p tab --lib

# SDK unit tests (PDA helpers & voucher vectors)
pnpm --dir sdk test

# App unit & API security tests (Vitest)
pnpm --dir app test

# Anchor integration suite (against local solana-test-validator)
anchor build
pnpm --dir tests install
anchor test
```

---

## 7. Test Coverage

### Anchor Integration Tests (`tests/tab.ts` — 13 tests)

**Happy path & refunds**
- Opens a 50 USDC tab, claims 20 USDC across two stalls, splits fees accurately, and refunds 30 USDC to the owner
- Rejects `refund` before `settle_ts`

**Signature & voucher validation**
- Accepts a voucher signed in JavaScript (`tweetnacl`) by the Rust program
- Rejects a signature from a different key
- Rejects vouchers targeting another stall or another event
- Rejects non-inline Ed25519 instruction offsets (index ≠ `u16::MAX`)
- Rejects a signed message that differs byte-for-byte from the rebuilt voucher
- Rejects a claim without the immediately preceding Ed25519 instruction

**Amounts & double spending**
- Rejects claiming the same voucher twice and rejects a lower cumulative amount
- Caps the second stall at the remaining balance and emits `Shortfall { missing: 20 }`
- Rounds every fee down (`floor(pay * fee_bps / 10_000)`) without creating or losing base units

**Closing & custody**
- Rejects `claim_vouchers` after `settle_ts`
- Exposes no organizer withdrawal instruction on the program IDL

### Additional Automated Suites
- **Rust (`programs/tab`):** 5 unit tests verifying 108-byte vector parity and Ed25519 sysvar parsing.
- **SDK (`sdk/test/`):** 7 unit tests verifying PDA seed layout, vault derivation, `u64` LE encoding, and Ed25519 test vectors.
- **App & API (`app/src/**/*.test.ts`):** 126 Vitest tests covering attendee payment limits, offline stall voucher acceptance, 4-voucher v0 + ALT claim serialization (`1,194 bytes`), service worker offline caching, faucet limits, sponsor allowlist rejections (14 tests, 11 rejection cases), and dashboard ledger aggregation.

---

## 8. Known Risks & Limitations

We keep our security posture explicit and honest (see `docs/avances/2026-11-27.md` T06 security review):

1. **Bounded offline double spending:** While offline, two stalls cannot see each other's vouchers, so an attendee could sign vouchers to both for more than their deposit. On-chain, the vault never pays more than `tab.deposited` (`pay = min(new, deposited - claimed_total)`); any unpaid portion is emitted as a `Shortfall` event visible on `/dashboard`. Maximum loss per tab is bounded and known: `N stalls × offline_cap − deposit`.
2. **Lost phone / spend key:** The local `spend_key` is lost with the phone, but the attendee's deposit remains safe in the program vault and refunds strictly to `tab.owner` after `settle_ts`. Until then, a finder could spend up to the remaining balance / stall caps.
3. **Unaudited hackathon prototype:** The program is deployed on devnet for hackathon demonstration and has not undergone a formal third-party audit.
4. **Account rent & upgrade authority:** `Tab` and `StallClaim` accounts are not closed yet (rent remains locked). Program upgrade authority is currently held by the deployer wallet during hackathon iteration (to enforce full immutability on production, run `solana program set-upgrade-authority <ID> --final`).

---

## 9. Next Steps

- **Local-network double-spend relay:** Lightweight venue Wi-Fi WebSocket relay so stalls share the latest cumulative total per tab even without internet access, rejecting cross-stall overspends offline.
- **Solana Pay entrance QR:** One-scan entrance deposit flow (`open_tab` via Solana Pay transaction request + sponsor).
- **Spend-key rotation & freeze:** Allow the real wallet (`tab.owner`) to freeze or rotate a lost phone's `spend_key` on-chain.
- **Rent reclamation & account closing:** Reclaim `Tab` and `StallClaim` rent safely after `settle_ts` and refund completion.
- **Native mobile & hardware:** Android Mobile Wallet Adapter support and optional NFC wristband/card signing for large festivals.

---

## 10. Pre-Existing Code & License

- **Pre-existing code:** None. All program, SDK, script, test, and app code in this repository was written during the Dev3pack 2026 hackathon (Nov 27–29, 2026), built on standard open-source dependencies (Anchor, `@solana/web3.js`, `@solana/spl-token`, Solana Wallet Adapter, Next.js, Tailwind CSS, `tweetnacl`, `qr-scanner`, `qrcode.react`).
- **Team:** `@Psybre` (program, SDK, tests, devnet deploy, security), `@marcell6449` (attendee & stall views, QR, offline service worker), `@santinofuentesAI` (dashboard, UI redesign, README, QA & demo).
