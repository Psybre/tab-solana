const fs = require("node:fs");
const path = require("node:path");
const { Keypair } = require("@solana/web3.js");
const nacl = require("tweetnacl");

const keypairFromByteSequence = (start) =>
  Keypair.fromSeed(
    Uint8Array.from({ length: 32 }, (_, index) => (start + index) & 0xff),
  );

const inputs = [
  [1, 0n],
  [11, 8_000_000n],
  [21, (1n << 64n) - 1n],
];

const vectors = inputs.map(([start, cumulativeAmount]) => {
  const event = keypairFromByteSequence(start);
  const stall = keypairFromByteSequence(start + 1);
  const tab = keypairFromByteSequence(start + 2);
  const spend = keypairFromByteSequence(start + 3);
  const message = Buffer.alloc(108);
  message.write("TAB1", 0, "ascii");
  event.publicKey.toBuffer().copy(message, 4);
  stall.publicKey.toBuffer().copy(message, 36);
  tab.publicKey.toBuffer().copy(message, 68);
  message.writeBigUInt64LE(cumulativeAmount, 100);

  return {
    event: event.publicKey.toBase58(),
    stall: stall.publicKey.toBase58(),
    tab: tab.publicKey.toBase58(),
    cumulativeAmount: cumulativeAmount.toString(),
    spendKey: spend.publicKey.toBase58(),
    spendSecretKeyHex: Buffer.from(spend.secretKey).toString("hex"),
    messageHex: message.toString("hex"),
    signatureHex: Buffer.from(
      nacl.sign.detached(message, spend.secretKey),
    ).toString("hex"),
  };
});

fs.writeFileSync(
  path.join(__dirname, "..", "test-vectors.json"),
  `${JSON.stringify({ version: 1, vectors }, null, 2)}\n`,
);
