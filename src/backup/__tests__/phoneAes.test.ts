import { hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { aesEncryptAsync } from 'expo-crypto';

import { phoneAes } from '../phoneAes';

jest.mock('expo-crypto', () => {
  const aes = jest.requireActual<typeof import('../testing/expoCryptoAes')>(
    '../testing/expoCryptoAes',
  );
  return { ...aes, aesEncryptAsync: jest.fn(aes.aesEncryptAsync) };
});

// Test case 16 of the GCM specification: AES-256 with associated data.
const input = {
  key: hexToBytes('feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308'),
  nonce: hexToBytes('cafebabefacedbaddecaf888'),
  additionalData: hexToBytes('feedfacedeadbeeffeedfacedeadbeefabaddad2'),
};
const plaintext = hexToBytes(
  'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72' +
    '1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39',
);
const ciphertext = hexToBytes(
  '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa' +
    '8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662' +
    '76fc6ece0f4e1768cddf8853bb2d551b',
);

it('encrypts to the ciphertext followed by the tag, with the given nonce and associated data', async () => {
  expect(await phoneAes.encrypt({ ...input, plaintext })).toEqual(ciphertext);
  expect(jest.mocked(aesEncryptAsync).mock.lastCall![2]).toEqual({
    nonce: { bytes: input.nonce },
    additionalData: input.additionalData,
  });
});

it('decrypts it, and rejects it with other associated data or cut short', async () => {
  expect(await phoneAes.decrypt({ ...input, ciphertext })).toEqual(plaintext);
  const other = { ...input, additionalData: utf8ToBytes('other') };
  await expect(phoneAes.decrypt({ ...other, ciphertext })).rejects.toThrow();
  await expect(
    phoneAes.decrypt({ ...input, ciphertext: ciphertext.slice(0, 8) }),
  ).rejects.toThrow();
});
