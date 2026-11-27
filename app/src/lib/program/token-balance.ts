import {
  getAccount,
  getAssociatedTokenAddressSync,
  TokenAccountNotFoundError,
} from "@solana/spl-token";
import type { Connection, PublicKey } from "@solana/web3.js";

/** Balance of the wallet's associated token account; zero if it has none. */
export async function readTokenBalance(
  connection: Connection,
  mint: PublicKey,
  owner: PublicKey,
): Promise<bigint> {
  try {
    const account = await getAccount(
      connection,
      getAssociatedTokenAddressSync(mint, owner),
    );
    return account.amount;
  } catch (error) {
    if (error instanceof TokenAccountNotFoundError) {
      return 0n;
    }
    throw error;
  }
}
