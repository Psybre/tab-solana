// T20: sets up a fresh TAB demo event on devnet with one command.
//
//   pnpm --dir scripts install
//   pnpm --dir scripts setup-devnet [--fresh-mint] [--end-in-minutes N] [--settle-after-minutes N]
//
// Keys are created once in keys/ (git-ignored) and reused on later runs. The test
// mint is reused too (see scripts/devnet.json) unless --fresh-mint is passed. Every
// run creates a NEW event and registers both stalls on it.
// Public addresses only are written to scripts/devnet.json. Private keys are never printed.

import * as anchor from "@anchor-lang/core";
import {
  createAssociatedTokenAccountIdempotent,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
  mintTo,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { AnchorProvider, BN, Program, Wallet } = anchor;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const DECIMALS = 6;
const UNIT = 10n ** BigInt(DECIMALS);
const DAY_MINUTES = 24 * 60;

const { values: args } = parseArgs({
  options: {
    rpc: { type: "string", default: process.env.RPC_URL ?? "https://api.devnet.solana.com" },
    "keys-dir": { type: "string", default: process.env.KEYS_DIR ?? path.join(REPO, "keys") },
    funder: { type: "string" },
    attendee: { type: "string", default: "8n15TeJTVK9gntb5AmwhGAQrutFUR1gtmSaGKZnmFucm" },
    "attendee-usdc": { type: "string", default: "100" },
    "fee-bps": { type: "string", default: "500" },
    "end-in-minutes": { type: "string", default: String(2 * DAY_MINUTES) },
    "settle-after-minutes": { type: "string", default: "10" },
    "fresh-mint": { type: "boolean", default: false },
    out: { type: "string", default: path.join(HERE, "devnet.json") },
  },
});

const keysDir = path.resolve(args["keys-dir"]!);
const funderPath = path.resolve(args.funder ?? path.join(keysDir, "devnet-deployer.json"));
const feeBps = Number(args["fee-bps"]);
const endInMin = Number(args["end-in-minutes"]);
const settleAfterMin = Number(args["settle-after-minutes"]);
const attendeeUsdc = BigInt(args["attendee-usdc"]!) * UNIT;

// Same limits the program enforces in create_event (AGENTS.md 4.3). Fail before paying fees.
if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 1000) throw new Error("--fee-bps must be 0..1000");
if (!(endInMin > 0) || endInMin > 30 * DAY_MINUTES - 5) throw new Error("--end-in-minutes must be > 0 and under 30 days");
if (!(settleAfterMin > 0) || settleAfterMin > 7 * DAY_MINUTES) throw new Error("--settle-after-minutes must be > 0 and at most 7 days");

// Minimum devnet SOL each wallet should hold; topped up from the funder when lower.
const SOL_TARGETS = {
  organizer: 0.1,
  sponsor: 0.3,
  faucetAuthority: 0.2,
  stall: 0.05,
};

const STALLS = [
  { name: "Tacos Lupita", file: "stall-tacos-lupita" },
  { name: "Bar Central", file: "stall-bar-central" },
];

const idl = JSON.parse(fs.readFileSync(path.join(REPO, "sdk", "idl", "tab.json"), "utf8"));
const programId = new PublicKey(idl.address);
const connection = new Connection(args.rpc!, "confirmed");

function readKeypair(file: string): Keypair {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
}

/** Loads keys/<name>.json or creates it. Optionally also writes a base58 secret for Phantom import. */
function loadOrCreateKey(name: string, { base58 = false } = {}): Keypair {
  const file = path.join(keysDir, `${name}.json`);
  let kp: Keypair;
  if (fs.existsSync(file)) {
    kp = readKeypair(file);
  } else {
    kp = Keypair.generate();
    fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
    console.log(`created keys/${name}.json`);
  }
  if (base58) {
    const b58File = path.join(keysDir, `${name}.base58.txt`);
    if (!fs.existsSync(b58File)) {
      fs.writeFileSync(b58File, bs58.encode(kp.secretKey) + "\n", { mode: 0o600 });
      console.log(`created keys/${name}.base58.txt (Phantom import)`);
    }
  }
  return kp;
}

async function topUp(funder: Keypair, label: string, to: PublicKey, targetSol: number): Promise<void> {
  const target = Math.round(targetSol * LAMPORTS_PER_SOL);
  const balance = await connection.getBalance(to);
  if (balance >= target) return;
  const lamports = target - balance;
  const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: funder.publicKey, toPubkey: to, lamports }));
  await sendAndConfirmTransaction(connection, tx, [funder]);
  console.log(`funded ${label} with ${(lamports / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
}

function previousConfig(): { mint?: string } {
  try {
    return JSON.parse(fs.readFileSync(args.out!, "utf8"));
  } catch {
    return {};
  }
}

async function main(): Promise<void> {
  fs.mkdirSync(keysDir, { recursive: true });
  if (!fs.existsSync(funderPath)) throw new Error(`funder keypair not found: ${funderPath} (pass --funder)`);
  const funder = readKeypair(funderPath);

  const programInfo = await connection.getAccountInfo(programId);
  if (!programInfo?.executable) throw new Error(`TAB program ${programId.toBase58()} is not deployed on ${args.rpc}`);

  const organizer = loadOrCreateKey("organizer");
  const sponsor = loadOrCreateKey("sponsor-fee-payer");
  const faucetAuthority = loadOrCreateKey("faucet-mint-authority");
  const stallKeys = STALLS.map((s) => ({ ...s, kp: loadOrCreateKey(s.file, { base58: true }) }));
  const attendee = new PublicKey(args.attendee!);

  const funderBalance = await connection.getBalance(funder.publicKey);
  console.log(`funder ${funder.publicKey.toBase58()} has ${(funderBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
  await topUp(funder, "organizer", organizer.publicKey, SOL_TARGETS.organizer);
  await topUp(funder, "sponsor fee payer", sponsor.publicKey, SOL_TARGETS.sponsor);
  await topUp(funder, "faucet mint authority", faucetAuthority.publicKey, SOL_TARGETS.faucetAuthority);
  for (const s of stallKeys) await topUp(funder, `stall ${s.name}`, s.kp.publicKey, SOL_TARGETS.stall);

  // ---- test USDC mint: 6 decimals, mint authority = faucet key, NO freeze authority (program rejects one).
  let mint: PublicKey | undefined;
  const prev = previousConfig();
  if (!args["fresh-mint"] && prev.mint) {
    try {
      const info = await getMint(connection, new PublicKey(prev.mint));
      if (info.decimals === DECIMALS && info.freezeAuthority === null && info.mintAuthority?.equals(faucetAuthority.publicKey)) {
        mint = info.address;
        console.log(`reusing test USDC mint ${mint.toBase58()}`);
      }
    } catch {
      // not found on this cluster: create a new one
    }
  }
  if (!mint) {
    mint = await createMint(connection, faucetAuthority, faucetAuthority.publicKey, null, DECIMALS);
    console.log(`created test USDC mint ${mint.toBase58()}`);
  }

  // ---- create_event
  const provider = new AnchorProvider(connection, new Wallet(organizer), { commitment: "confirmed" });
  const program = new Program(idl, provider);
  const eventId = BigInt(Date.now());
  const [event] = PublicKey.findProgramAddressSync(
    [Buffer.from("event"), organizer.publicKey.toBuffer(), new BN(eventId.toString()).toArrayLike(Buffer, "le", 8)],
    programId,
  );
  const vault = getAssociatedTokenAddressSync(mint, event, true);
  const now = Math.floor(Date.now() / 1000);
  const endTs = now + Math.round(endInMin * 60);
  const settleTs = endTs + Math.round(settleAfterMin * 60);
  const createSig = await program.methods
    .createEvent(new BN(eventId.toString()), feeBps, new BN(endTs), new BN(settleTs))
    .accountsStrict({
      organizer: organizer.publicKey,
      event,
      mint,
      vault,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  console.log(`create_event ${createSig}`);

  // ---- register_stall x2, plus the token accounts claim_vouchers pays into
  const organizerToken = await createAssociatedTokenAccountIdempotent(connection, organizer, mint, organizer.publicKey);
  const stalls = [];
  for (const s of stallKeys) {
    const [stall] = PublicKey.findProgramAddressSync(
      [Buffer.from("stall"), event.toBuffer(), s.kp.publicKey.toBuffer()],
      programId,
    );
    const sig = await program.methods
      .registerStall(s.name)
      .accountsStrict({ organizer: organizer.publicKey, event, wallet: s.kp.publicKey, stall, systemProgram: SystemProgram.programId })
      .rpc();
    console.log(`register_stall "${s.name}" ${sig}`);
    const token = await createAssociatedTokenAccountIdempotent(connection, organizer, mint, s.kp.publicKey);
    stalls.push({ name: s.name, wallet: s.kp.publicKey.toBase58(), stall: stall.toBase58(), token: token.toBase58(), keyFile: `keys/${s.file}.json` });
  }

  // ---- test USDC for the demo attendee (tops up to the target, so reruns don't keep adding)
  const attendeeToken = await createAssociatedTokenAccountIdempotent(connection, faucetAuthority, mint, attendee);
  const have = (await getAccount(connection, attendeeToken)).amount;
  if (have < attendeeUsdc) {
    const sig = await mintTo(connection, faucetAuthority, mint, attendeeToken, faucetAuthority, attendeeUsdc - have);
    console.log(`minted ${(attendeeUsdc - have) / UNIT} test USDC to attendee ${attendee.toBase58()} ${sig}`);
  } else {
    console.log(`attendee already holds ${have / UNIT} test USDC`);
  }

  const out = {
    cluster: "devnet",
    rpc: args.rpc,
    createdAt: new Date().toISOString(),
    programId: programId.toBase58(),
    mint: mint.toBase58(),
    decimals: DECIMALS,
    mintAuthority: faucetAuthority.publicKey.toBase58(),
    freezeAuthority: null,
    event: event.toBase58(),
    eventId: eventId.toString(),
    vault: vault.toBase58(),
    feeBps,
    endTs,
    settleTs,
    endIso: new Date(endTs * 1000).toISOString(),
    settleIso: new Date(settleTs * 1000).toISOString(),
    organizer: organizer.publicKey.toBase58(),
    organizerToken: organizerToken.toBase58(),
    stalls,
    sponsorFeePayer: sponsor.publicKey.toBase58(),
    attendee: attendee.toBase58(),
    attendeeToken: attendeeToken.toBase58(),
  };
  fs.writeFileSync(args.out!, JSON.stringify(out, null, 2) + "\n");
  console.log(`\nwrote ${path.relative(REPO, args.out!)}`);
  console.log(`NEXT_PUBLIC_PROGRAM_ID=${out.programId}`);
  console.log(`NEXT_PUBLIC_MINT=${out.mint}`);
  console.log(`NEXT_PUBLIC_EVENT=${out.event}`);
  console.log(`event ends ${out.endIso}, refunds open ${out.settleIso}`);
}

// Exit explicitly: web3.js can leave confirmation polls running after the last await,
// and on a rate-limited RPC one of them fails after the work is already done.
main().then(() => process.exit(0), (e) => {
  console.error(e instanceof Error ? e.message : e);
  if (e?.logs) console.error(e.logs.join("\n"));
  process.exit(1);
});
