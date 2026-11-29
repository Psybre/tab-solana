# TAB pitch FAQ

Answers we need ready for judges. Every claim about another project links to its source. Claims about TAB point to code on `main`.

Last checked: 2026-11-28 (Costa Rica), T28 fact-check. Payment-channels repo read at commit `3ffa4d6` of `solana-foundation/payment-channels`. Rule: every claim about Solana or another project has a link; anything we could not source was removed or rephrased qualitatively. We do not quote throughput (TPS) or finality numbers.

---

## 1. "How is this different from the Solana Foundation's payment channels?"

**Short answer:** Payment channels are a one-payer, one-payee escrow built for AI agents paying APIs (x402 `upto`, MPP `session`). TAB is one deposit that many stalls at one event can draw from, offline, with the organizer's fee split on-chain in the same claim and an automatic refund window. Same core idea (cumulative Ed25519 vouchers checked through the Ed25519 precompile); different shape and use case.

### What payment channels are (verified)

- Repo: https://github.com/solana-foundation/payment-channels (MIT, live on mainnet at `CHNLxYvVA28MJP9PrFuDXccuoGXAx7jBacfLEkahyGsX`, audited by Cantina in July 2026, per the README).
- Announcement: https://solana.com/news/payment-channels-1-million-payments-per-second ("Think of it like a bar tab or a prepaid meter").
- Lifecycle (README): `open` (escrow a ceiling) → off-chain cumulative vouchers → `settle` (Ed25519 precompile + watermark) → `settle_and_seal` / `request_close` + grace → `distribute` (payouts + payer refund + close) → `reclaim` rent.
- **One payer, one payee per channel:** the channel PDA is derived from `payer, payee, mint, authorized_signer, salt, open_slot` and the voucher binds `channel_id` only. Source: README "Architecture" and `docs/001-payment-channel-state-machine.md` (https://github.com/solana-foundation/payment-channels/blob/main/docs/001-payment-channel-state-machine.md).
- Revenue splits exist, but on the **merchant side of one channel**: up to 32 `(recipient, bps)` entries committed at `open` as a SHA-256 hash and paid by `distribute`; the payee gets the remainder. Source: `docs/003-program-instructions.md` (https://github.com/solana-foundation/payment-channels/blob/main/docs/003-program-instructions.md).
- Voucher: 50 bytes, `magic | channel_id | cumulative_amount | expires_at`, one signature per Ed25519 instruction (the parser pins a canonical single-signature layout). Source: README "Voucher wire format" and `program/payment_channels/src/instructions/helpers/ed25519/parse.rs`.
- Batch settlement across many channels (`settleBatch`, ADR-004) is **proposed, not implemented**. Source: README "Future work".

### Side by side

| | Solana Foundation payment channels | TAB |
| --- | --- | --- |
| Use case | AI agents paying APIs per token/request (x402, MPP) | People paying stalls at a festival, phones offline |
| Shape | 1 payer → 1 payee per channel | 1 attendee deposit → any registered stall of the event |
| Custody | Program escrow (channel PDA's ATA); nobody else can take it | Program vault (ATA of the Event PDA); there is no instruction that lets the organizer withdraw (`programs/tab/src/lib.rs`, AGENTS.md 4.3) |
| Voucher | 50 B, bound to one channel, optional expiry | 108 B, bound to (event, stall, tab), no expiry; claims close at `settle_ts` |
| Cumulative | Yes, one watermark per channel | Yes, one watermark per (tab, stall) (`StallClaim`), plus a tab-wide `claimed_total` cap |
| Over-spend across payees | Not possible: one payee, capped at deposit | Possible offline across stalls; on-chain the stall gets `min(new, remaining)` and a `Shortfall` event reports the rest |
| Who settles | Permissionless crank (`settle`) | The stall wallet (`claim_vouchers`, signer) |
| Fee | Optional merchant-side splits committed at open, paid by `distribute` | One event-wide `fee_bps` (≤ 10%), split in the same `claim_vouchers` transaction |
| Many payers in one tx | Not today (ADR-004 proposed) | Yes: one `claim_vouchers` settles vouchers from up to 4 attendees' tabs at once (v0 transaction + Address Lookup Table, 1,194 bytes; falls back to 2 per legacy transaction) (`app/src/lib/stall/claim.ts`, T07 in `docs/avances/2026-11-27.md`) |
| Refund | Payer can `request_close`, wait one grace period, then `withdraw_payer` / `distribute` | Anyone calls `refund` after `settle_ts`; money only goes to the tab owner's token account |
| Rent | Fully reclaimed (`reclaim`) | Not reclaimed yet (Tab and StallClaim stay open; see T06 findings) |
| Maturity | Mainnet, audited | Hackathon devnet program, not audited |

**What to say:** "Payment channels are one payer and one payee, built for agents. TAB is one deposit that works across every stall at the event, offline, with the festival's fee split in the claim transaction and a refund nobody has to approve. Same Solana primitives underneath: Ed25519 precompile and PDAs."

**What not to say:** don't claim payment channels have no splits (they do, merchant-side) or no refunds (they do). Don't claim TAB is audited.

## 2. "What if the attendee loses their phone?"

The spend key (the key that signs vouchers) lives on the phone and is lost with it, but the money is not. The deposit sits in the program vault, and after `settle_ts` anyone can call `refund`, which pays `deposited - claimed_total` **only** to a token account owned by the tab owner's real wallet (`programs/tab/src/instructions/refund.rs`, `token::authority = tab.owner`). The person who finds the phone could try to spend at stalls until the stall caps or the deposit run out; a "freeze / rotate spend key" instruction is a next step, not in the MVP.

## 3. "What if someone spends twice while offline?"

Offline, a stall can only check that the voucher is signed by the tab's spend key, that the cumulative amount is not above the deposit, and that it is under the stall's offline cap. Two stalls can each accept the same balance. On-chain, the program pays at most what is left in the tab (`pay = min(new, deposited - claimed_total)`), so the vault never pays more than the attendee deposited, and the unpaid part is emitted as a `Shortfall` event that the dashboard shows.

The loss is bounded and known: at most `N stalls × offline cap − deposit` per tab (plan, "Stall offline flow"). The next step is the local-network relay (T09), where stalls share the latest cumulative per tab over Wi-Fi.

## 4. "Can the organizer take the money?"

No. The vault's authority is the Event PDA, and the program has exactly two outgoing transfers: `claim_vouchers` (to the stall wallet's token account and the organizer's fee, both computed from attendee-signed vouchers) and `refund` (to the tab owner). There is no organizer withdraw. The organizer also cannot change `fee_bps` or `settle_ts` after `create_event`. Honest caveat: the organizer chooses `settle_ts` at creation, so the app should show it before the attendee deposits (see T06 finding M-1).

## 5. "Why Solana?"

- **Native Ed25519 precompile:** the program checks voucher signatures made by a browser key, several in one Ed25519 instruction, by reading that instruction through the instructions sysvar. No custom on-chain crypto (`programs/tab/src/ed25519.rs`). Docs: https://solana.com/docs/core/programs/precompiles
- **PDAs:** the vault is owned by the Event PDA, which has no private key; only the program can sign for it. Docs: https://solana.com/docs/core/pda
- **Separate fee payer:** a sponsor pays SOL fees and Tab rent, so attendees only need USDC (`open_tab` has a separate `payer`; allowlist in `app/src/app/api/sponsor/validate.ts`). Docs: https://solana.com/docs/core/fees ("The transaction's fee payer pays, and that can be your app rather than your customer.")
- **Cheap batch claims:** the base fee is 5,000 lamports per signature (https://solana.com/docs/core/fees), and a batch of up to 4 vouchers is one transaction signed only by the stall. Legacy transactions are limited to 1,232 bytes (https://solana.com/docs/core/transactions), so the batch of 4 uses a v0 transaction with an Address Lookup Table (https://solana.com/developers/guides/advanced/lookup-tables): 1,194 bytes, measured in T07.
- **Native USDC:** Circle issues USDC natively on Solana (https://www.circle.com/multi-chain-usdc/solana). On devnet we use our own test mint (no freeze authority).
- **Solana Pay and Phantom links:** `/api/solana-pay` follows the transaction request spec (https://solana.com/developers/docs/tools/solana-pay/specification/version1-1); QRs are Phantom browse links that any camera opens (https://docs.phantom.com/phantom-deeplinks/other-methods/browse).

**What to say about other chains:** "Ethereum has no Ed25519 precompile; the proposal (EIP-665, https://eips.ethereum.org/EIPS/eip-665) is Stagnant." **What not to say:** no TPS, finality or "fractions of a cent" numbers unless we show a source; no "hundreds of vouchers per transaction" (it is up to 4).

## 6. "How does TAB make money?"

On-chain today: every claim pays the event's `fee_bps` (5% in the demo event, at most 10%) to the organizer, in the same transaction. TAB's own revenue is a plan, not code: a SaaS fee per event or a platform share of that fee (a second fee recipient is on the roadmap). TAB never keeps unspent balances. See README section 11.

## Sources

- https://github.com/solana-foundation/payment-channels (README, `docs/001-payment-channel-state-machine.md`, `docs/003-program-instructions.md`, `program/payment_channels/src/instructions/helpers/ed25519/parse.rs`), commit `3ffa4d6`
- https://solana.com/news/payment-channels-1-million-payments-per-second
- https://solana-foundation.github.io/payment-channels/
- https://solana.com/docs/core/programs/precompiles
- https://solana.com/docs/core/pda
- https://solana.com/docs/core/fees
- https://solana.com/docs/core/transactions
- https://solana.com/developers/guides/advanced/lookup-tables
- https://solana.com/developers/docs/tools/solana-pay/specification/version1-1
- https://docs.phantom.com/phantom-deeplinks/other-methods/browse
- https://www.circle.com/multi-chain-usdc/solana
- https://eips.ethereum.org/EIPS/eip-665
- TAB code on `main`: `programs/tab/src/`
