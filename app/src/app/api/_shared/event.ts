import { PublicKey, type Connection } from "@solana/web3.js";
import { ConfigError } from "./server-config";

/** Event layout: 8-byte discriminator, organizer (32), event_id (8), then mint (32). */
export async function mintFromEvent(connection: Connection, event: PublicKey): Promise<PublicKey> {
  const info = await connection.getAccountInfo(event);
  if (!info || info.data.length < 80) throw new ConfigError("NEXT_PUBLIC_EVENT does not point to a TAB event");
  return new PublicKey(info.data.subarray(48, 80));
}
