/**
 * One Ed25519 precompile instruction carrying several signatures, in the layout
 * `programs/tab/src/ed25519.rs` reads. web3.js only builds the single-signature
 * case; this is that layout repeated.
 */
import { Buffer } from "buffer";
import { Ed25519Program, TransactionInstruction } from "@solana/web3.js";

const HEADER_BYTES = 2;
const OFFSETS_BYTES = 14;
const PUBLIC_KEY_BYTES = 32;
const SIGNATURE_BYTES = 64;
/** "Inside this same instruction": the only value the program accepts. */
const THIS_INSTRUCTION = 0xffff;

export interface SignedMessage {
  publicKey: Uint8Array;
  signature: Uint8Array;
  message: Uint8Array;
}

/** The program matches signature `i` with voucher `i`: order matters. */
export function buildEd25519Instruction(
  signed: SignedMessage[],
): TransactionInstruction {
  const dataStart = HEADER_BYTES + signed.length * OFFSETS_BYTES;
  const dataBytes = signed.reduce(
    (total, { message }) =>
      total + PUBLIC_KEY_BYTES + SIGNATURE_BYTES + message.length,
    0,
  );
  const data = Buffer.alloc(dataStart + dataBytes);
  data.writeUInt8(signed.length, 0);

  let cursor = dataStart;
  signed.forEach(({ publicKey, signature, message }, index) => {
    const publicKeyOffset = cursor;
    const signatureOffset = publicKeyOffset + PUBLIC_KEY_BYTES;
    const messageOffset = signatureOffset + SIGNATURE_BYTES;
    [
      signatureOffset,
      THIS_INSTRUCTION,
      publicKeyOffset,
      THIS_INSTRUCTION,
      messageOffset,
      message.length,
      THIS_INSTRUCTION,
    ].forEach((value, field) => {
      data.writeUInt16LE(
        value,
        HEADER_BYTES + index * OFFSETS_BYTES + field * 2,
      );
    });
    data.set(publicKey, publicKeyOffset);
    data.set(signature, signatureOffset);
    data.set(message, messageOffset);
    cursor = messageOffset + message.length;
  });

  return new TransactionInstruction({
    keys: [],
    programId: Ed25519Program.programId,
    data,
  });
}
