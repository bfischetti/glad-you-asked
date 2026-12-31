import { nodeAes } from '@/domain/testing/nodeAes';

// Test only. The part of expo-crypto's AES that the app uses, on Node's cipher. Spread it into a
// mock of expo-crypto.

export class AESEncryptionKey {
  private constructor(readonly raw: Uint8Array) {}

  static async import(bytes: Uint8Array): Promise<AESEncryptionKey> {
    if (![16, 24, 32].includes(bytes.length)) throw new Error('Invalid key size');
    return new AESEncryptionKey(bytes);
  }
}

export class AESSealedData {
  private constructor(
    readonly nonce: Uint8Array,
    readonly ciphertextWithTag: Uint8Array,
  ) {}

  static fromParts(nonce: Uint8Array, ciphertextWithTag: Uint8Array): AESSealedData {
    if (ciphertextWithTag.length < 16) throw new Error('Invalid sealed data');
    return new AESSealedData(nonce, ciphertextWithTag);
  }

  /** Without the tag unless asked, as on a phone. */
  async ciphertext({ includeTag = false } = {}): Promise<Uint8Array> {
    return includeTag ? this.ciphertextWithTag : this.ciphertextWithTag.slice(0, -16);
  }
}

export async function aesEncryptAsync(
  plaintext: Uint8Array,
  key: AESEncryptionKey,
  options: { nonce: { bytes: Uint8Array }; additionalData: Uint8Array },
): Promise<AESSealedData> {
  const nonce = options.nonce.bytes;
  const { additionalData } = options;
  return AESSealedData.fromParts(
    nonce,
    await nodeAes.encrypt({ key: key.raw, nonce, additionalData, plaintext }),
  );
}

export async function aesDecryptAsync(
  { nonce, ciphertextWithTag }: AESSealedData,
  key: AESEncryptionKey,
  { additionalData }: { additionalData: Uint8Array },
): Promise<Uint8Array> {
  return nodeAes.decrypt({ key: key.raw, nonce, additionalData, ciphertext: ciphertextWithTag });
}
