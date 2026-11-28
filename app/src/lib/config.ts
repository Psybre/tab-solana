import idl from "@tab/idl";
import { PublicKey } from "@solana/web3.js";

// Next.js only inlines NEXT_PUBLIC_* variables that are referenced statically.
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

export const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || idl.address,
);

/** The event this deployment serves, printed by the devnet setup script. */
export const EVENT_ADDRESS = process.env.NEXT_PUBLIC_EVENT
  ? new PublicKey(process.env.NEXT_PUBLIC_EVENT)
  : null;
