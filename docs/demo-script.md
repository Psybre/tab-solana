# TAB demo video script (< 3 minutes)

For the submission video (H2) and the live demo. Target length **2:50**, leaving 10 seconds of margin. Voice in English (or Spanish with English subtitles).

## Setup before recording

- **Attendee phone:** Phantom on Solana Devnet (Settings → Developer settings → Testnet mode → Solana Devnet), a fresh account with **0 SOL**. Screen recording on.
- **Stall device:** a second phone (better camera) or a laptop, with the Tacos Lupita wallet in Phantom, `https://tab-solana.vercel.app/stall` opened **once online** so the service worker caches it and the tabs preload.
- **Laptop:** `/dashboard` open, plus a tab with the Solana Explorer on devnet.
- **Short event for the refund shot (optional):** `pnpm --dir scripts setup-devnet --end-in-minutes 5 --settle-after-minutes 2`, then point the app at the new event (Vercel env `NEXT_PUBLIC_EVENT` + redeploy, or run locally). Otherwise show the countdown and use a recorded refund.
- **Fallback:** if a camera won't scan, add `?debug=1` and paste the QR text. Record a full backup take.
- Check the sponsor and faucet respond: `GET https://tab-solana.vercel.app/api/sponsor` returns JSON with `feePayer`.

## Shot list

| Time | Shot | On screen | Voice-over |
| --- | --- | --- | --- |
| 0:00–0:20 | **Problem** | Festival photo or crowd b-roll; a wristband top-up line | "You load 50 dollars onto a festival wristband. You spend 20. Who holds the other 30, and when do you get them back? And why does the taco stand wait weeks to get paid, with no signal to run a card?" |
| 0:20–0:35 | **Idea** | Title card: "TAB: custody-free payments for events" | "TAB puts the money in a Solana program nobody controls. You pay with a QR, even offline. The stall is paid directly. Your leftover comes back by itself." |
| 0:35–1:00 | **Entrance** (phone 1) | Scan the entrance QR with the camera → TAB opens in Phantom → "Get test USDC" → deposit 50 → confirm once | "At the entrance I scan one QR. I have zero SOL: the event sponsors the fees. My 50 USDC go into the event vault, a program account no person has the key to." |
| 1:00–1:15 | **Order** (stall) | Stall types 8 USDC, shows order QR; phone scans it: "Pay 8 USDC to Tacos Lupita" | "The stall asks for 8. I confirm on my phone." |
| 1:15–1:45 | **Offline moment** | Turn the stall to **airplane mode** (show the icon). Phone shows the voucher QR; stall scans it: accepted. Repeat with a second purchase | "The stall has no internet. My phone signs a voucher with a local key, and the stall verifies the signature on the device. No network, no card terminal." |
| 1:45–2:10 | **Settle** | Stall back online → automatic claim → open the transaction in the Explorer: stall payout and organizer fee in the same transaction | "When the stall reconnects, one Solana transaction settles up to four customers. The program checks every signature with Solana's Ed25519 precompile, pays the stall and splits the festival's 5% fee in the same transaction." |
| 2:10–2:30 | **Dashboard + refund** | `/dashboard`: vault verified, sales per stall, fees; countdown; "Refund all · 0 SOL"; attendee wallet balance goes up | "Everything is on-chain and auditable. After the event anyone can trigger the refund, and the leftover can only go back to my wallet. There is no function that lets the organizer keep it." |
| 2:30–2:45 | **Why Solana** | Slide: Ed25519 precompile · PDAs · fee payer · lookup tables · USDC · Solana Pay / Phantom links | "This only works this simply on Solana: native Ed25519 verification, program-owned vaults, sponsored fees and USDC that our users already hold." |
| 2:45–2:55 | **Closing** | Live URL, repo, team | "TAB. Festivals today; stadiums, fairs and conferences next. Try it at tab-solana.vercel.app." |

## Live demo (if presenting)

Same order, about 2 minutes: entrance QR → deposit → order → airplane mode → voucher → reconnect and claim → dashboard. Rehearse three times in a row before presenting (H2).

## Answers to keep ready

See [`pitch-faq.md`](pitch-faq.md): payment channels comparison, lost phone, offline double spend (bounded by the stall cap, reported as `Shortfall`, fixed by the T09 relay on the roadmap), organizer custody, why Solana, business model.
