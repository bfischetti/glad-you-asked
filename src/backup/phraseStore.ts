import {
  deleteItemAsync,
  getItemAsync,
  setItemAsync,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} from 'expo-secure-store';

import type { PhraseSlot } from '@/db/settings';

/** The Keychain on iOS and a Keystore-encrypted file on Android. The notebook says which is in use. */
const itemName = (slot: PhraseSlot) => `recovery_phrase_${slot}`;

export async function storePhrase(slot: PhraseSlot, phrase: string): Promise<void> {
  // Never copied to another phone, not even in an encrypted phone backup.
  await setItemAsync(itemName(slot), phrase, {
    keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export function readPhrase(slot: PhraseSlot): Promise<string | null> {
  return getItemAsync(itemName(slot));
}

export async function deletePhrase(slot: PhraseSlot): Promise<void> {
  await deleteItemAsync(itemName(slot));
}

export async function deleteAllPhrases(): Promise<void> {
  await Promise.all([deletePhrase('a'), deletePhrase('b')]);
}
