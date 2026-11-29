# TAB voucher specification

Status: frozen contract. Changes require explicit approval from @Psybre.

## Signed message

A voucher signs exactly 108 bytes. Public keys are their raw 32-byte Ed25519
representations; no Base58 text, length prefix, discriminator, or padding is
included.

| Offset | Size | Encoding | Field |
| ---: | ---: | --- | --- |
| 0 | 4 | ASCII | `TAB1` |
| 4 | 32 | raw bytes | Event public key |
| 36 | 32 | raw bytes | Stall PDA public key |
| 68 | 32 | raw bytes | Tab PDA public key |
| 100 | 8 | unsigned little-endian | Cumulative amount in token base units |

`cumulative_amount` is a `u64` and therefore ranges from 0 through
18,446,744,073,709,551,615. TAB's test USDC mint uses six decimals.

The attendee's local Ed25519 spend key signs these bytes. The wallet key does
not sign vouchers. A signature is 64 bytes and verification uses the
`spend_key` stored in the Tab account.

## Semantics

There is no nonce. For each `(tab, stall)` pair, the cumulative amount only
increases. A stall retains only the latest valid voucher for each tab. On-chain
settlement (`claim_vouchers`) pays the difference between the new cumulative amount and the
amount already recorded in the corresponding StallClaim account.

## QR payloads

Voucher (attendee to stall):

```json
{"v":1,"event":"<base58>","stall":"<base58>","tab":"<base58>","cum":"<u64 decimal string>","sig":"<base58 64-byte signature>"}
```

Order (stall to attendee):

```json
{"v":1,"t":"order","event":"<base58>","stall":"<base58>","name":"<stall name>","amount":"<u64 decimal string>"}
```

Amounts are decimal strings so JavaScript never loses `u64` precision.

The order JSON is the contract. To let any phone camera open it, the stall's QR
wraps the same JSON in a Phantom browse universal link:
`https://phantom.com/ul/browse/<urlencoded <origin>/attendee?order=<urlencoded JSON>>?ref=<urlencoded origin>`.
The attendee app accepts that link, the plain `/attendee?order=` URL, or the
bare JSON. The voucher QR is always the bare JSON above.

## Worked example

An attendee has paid Tacos Lupita 8 USDC, then 4 USDC more. The second voucher
signs `cumulative_amount = 12000000` (12 USDC in base units), not 4. If the
stall has already claimed 8 USDC for this tab, `claim_vouchers` pays only the
new 4 USDC (minus the event fee). A stall that presents the 8 USDC voucher
again, or any lower amount, is rejected.

## Compatibility vectors

[`sdk/test-vectors.json`](../sdk/test-vectors.json) contains fixed public keys,
messages, and signatures. TypeScript and Rust implementations must reproduce
every byte and signature in that file exactly.
