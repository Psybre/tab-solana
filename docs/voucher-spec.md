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
settlement pays the difference between the new cumulative amount and the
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

## Compatibility vectors

[`sdk/test-vectors.json`](../sdk/test-vectors.json) contains fixed public keys,
messages, and signatures. TypeScript and Rust implementations must reproduce
every byte and signature in that file exactly.
