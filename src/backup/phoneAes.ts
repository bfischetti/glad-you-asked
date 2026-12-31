import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';

import type { AesGcm } from '@/domain/snapshot';

/** AES-256-GCM from the phone's operating system: CryptoKit on iOS, `Cipher` on Android. */
export const phoneAes: AesGcm = {
  async encrypt({ key, nonce, additionalData, plaintext }) {
    const sealed = await aesEncryptAsync(plaintext, await AESEncryptionKey.import(key), {
      nonce: { bytes: nonce },
      additionalData,
    });
    return sealed.ciphertext({ includeTag: true });
  },
  async decrypt({ key, nonce, additionalData, ciphertext }) {
    return aesDecryptAsync(
      AESSealedData.fromParts(nonce, ciphertext),
      await AESEncryptionKey.import(key),
      { additionalData },
    );
  },
};
