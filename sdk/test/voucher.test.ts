import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "chai";
import { PublicKey } from "@solana/web3.js";
import {
  encodeVoucher,
  signVoucher,
  U64_MAX,
  verifyVoucher,
  VOUCHER_LENGTH,
} from "../voucher";

interface TestVector {
  event: string;
  stall: string;
  tab: string;
  cumulativeAmount: string;
  spendKey: string;
  spendSecretKeyHex: string;
  messageHex: string;
  signatureHex: string;
}

const vectors = JSON.parse(
  readFileSync(join(__dirname, "..", "test-vectors.json"), "utf8"),
) as { version: number; vectors: TestVector[] };

function fields(vector: TestVector) {
  return {
    event: new PublicKey(vector.event),
    stall: new PublicKey(vector.stall),
    tab: new PublicKey(vector.tab),
    cumulativeAmount: BigInt(vector.cumulativeAmount),
  };
}

describe("voucher encoding and signatures", () => {
  it("reproduces every fixed 108-byte vector", () => {
    expect(vectors.version).to.equal(1);
    for (const vector of vectors.vectors) {
      const encoded = encodeVoucher(fields(vector));
      expect(encoded).to.have.length(VOUCHER_LENGTH);
      expect(encoded.toString("hex")).to.equal(vector.messageHex);
    }
  });

  it("reproduces every fixed Ed25519 signature", () => {
    for (const vector of vectors.vectors) {
      const signature = signVoucher(
        fields(vector),
        Buffer.from(vector.spendSecretKeyHex, "hex"),
      );
      expect(Buffer.from(signature).toString("hex")).to.equal(
        vector.signatureHex,
      );
      expect(
        verifyVoucher(
          fields(vector),
          signature,
          new PublicKey(vector.spendKey),
        ),
      ).to.equal(true);
    }
  });

  it("rejects a changed message, signature, or signing key", () => {
    const [vector, other] = vectors.vectors;
    const signature = Buffer.from(vector.signatureHex, "hex");
    expect(
      verifyVoucher(
        { ...fields(vector), cumulativeAmount: 1n },
        signature,
        new PublicKey(vector.spendKey),
      ),
    ).to.equal(false);

    const changedSignature = Buffer.from(signature);
    changedSignature[0] ^= 1;
    expect(
      verifyVoucher(
        fields(vector),
        changedSignature,
        new PublicKey(vector.spendKey),
      ),
    ).to.equal(false);
    expect(
      verifyVoucher(
        fields(vector),
        signature,
        new PublicKey(other.spendKey),
      ),
    ).to.equal(false);
  });

  it("enforces u64 amounts and Ed25519 input lengths", () => {
    const vector = vectors.vectors[0];
    expect(() =>
      encodeVoucher({ ...fields(vector), cumulativeAmount: -1n }),
    ).to.throw(RangeError);
    expect(() =>
      encodeVoucher({ ...fields(vector), cumulativeAmount: U64_MAX + 1n }),
    ).to.throw(RangeError);
    expect(() => signVoucher(fields(vector), new Uint8Array(32))).to.throw(
      RangeError,
    );
    expect(
      verifyVoucher(
        fields(vector),
        new Uint8Array(63),
        new PublicKey(vector.spendKey),
      ),
    ).to.equal(false);
  });
});
