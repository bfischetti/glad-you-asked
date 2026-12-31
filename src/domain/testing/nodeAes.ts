/// <reference types="node" />
import { createCipheriv, createDecipheriv } from 'node:crypto';

import type { AesGcm } from '../snapshot';

const TAG_BYTES = 16;

/** Test only. AES-256-GCM from Node, in place of the phone's. */
export const nodeAes: AesGcm = {
  async encrypt({ key, nonce, additionalData, plaintext }) {
    const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES });
    cipher.setAAD(additionalData);
    return new Uint8Array(
      Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]),
    );
  },
  async decrypt({ key, nonce, additionalData, ciphertext }) {
    const cipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES });
    cipher.setAAD(additionalData);
    cipher.setAuthTag(ciphertext.subarray(-TAG_BYTES));
    return new Uint8Array(
      Buffer.concat([cipher.update(ciphertext.subarray(0, -TAG_BYTES)), cipher.final()]),
    );
  },
};
