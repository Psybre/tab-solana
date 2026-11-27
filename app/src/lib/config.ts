// Next.js only inlines NEXT_PUBLIC_* variables that are referenced statically.
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";
