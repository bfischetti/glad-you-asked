import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { entropyToMnemonic, mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';

/** A cryptographically secure random source, passed in to keep this module pure. */
export type RandomBytes = (length: number) => Uint8Array;

export const RECOVERY_PHRASE_WORDS = 12;
export const CONFIRMATION_WORDS = 3;
const ENTROPY_BYTES = 16;

// Changing any of these makes every existing encrypted Snapshot unreadable.
const KEY_SALT = 'glad-you-asked';
const KEY_INFO = 'snapshot-key-v1';
const KEY_BYTES = 32;

export type RecoveryPhraseProblem =
  | { readonly kind: 'wordCount'; readonly count: number }
  /** `position` counts from 1, as shown to the owner. */
  | { readonly kind: 'unknownWord'; readonly word: string; readonly position: number }
  | { readonly kind: 'badChecksum' };

/**
 * When logging, log `message` only, never the whole error: `problem` can hold a mistyped
 * word, often one letter away from the real one. It is a getter as a safety net, so
 * printing, spreading or serialising the error leaves it out.
 */
export class RecoveryPhraseError extends Error {
  readonly #problem: RecoveryPhraseProblem;

  constructor(problem: RecoveryPhraseProblem) {
    super(`Invalid Recovery phrase: ${problem.kind}`);
    this.name = 'RecoveryPhraseError';
    this.#problem = problem;
  }

  get problem(): RecoveryPhraseProblem {
    return this.#problem;
  }
}

/** A new Recovery phrase: 12 words separated by single spaces. */
export function generateRecoveryPhrase(randomBytes: RandomBytes): string {
  const entropy = randomBytes(ENTROPY_BYTES);
  if (entropy.length !== ENTROPY_BYTES) {
    throw new Error(`Expected ${ENTROPY_BYTES} random bytes, got ${entropy.length}`);
  }
  return entropyToMnemonic(entropy, wordlist);
}

/** The typed phrase, normalised. Throws a `RecoveryPhraseError` if it can't be a real one. */
export function parseRecoveryPhrase(typed: string): string {
  return parse(typed).phrase;
}

/** The 32-byte key for encrypted Snapshots. Throws a `RecoveryPhraseError` like parsing does. */
export function deriveSnapshotKey(phrase: string): Uint8Array {
  // The phrase already holds 128 random bits, so a slow KDF would add nothing.
  const { entropy } = parse(phrase);
  return hkdf(sha256, entropy, utf8ToBytes(KEY_SALT), utf8ToBytes(KEY_INFO), KEY_BYTES);
}

/** Which words to ask for when confirming: 3 distinct positions from 1 to 12, ascending. */
export function pickConfirmationPositions(randomBytes: RandomBytes): number[] {
  // Bytes at or above the largest multiple of 12 are skipped, or low positions come up more.
  const limit = 256 - (256 % RECOVERY_PHRASE_WORDS);
  const positions = new Set<number>();
  while (positions.size < CONFIRMATION_WORDS) {
    const [byte] = randomBytes(1);
    if (byte === undefined) throw new Error('The random source returned no bytes');
    if (byte < limit) positions.add((byte % RECOVERY_PHRASE_WORDS) + 1);
  }
  return [...positions].sort((a, b) => a - b);
}

/**
 * The asked positions whose answer is missing or wrong. The phrase is confirmed when this
 * is empty.
 */
export function wrongConfirmationPositions(
  phrase: string,
  positions: readonly number[],
  answers: Readonly<Record<number, string>>,
): number[] {
  const words = splitWords(phrase);
  return positions.filter((position) => {
    const word = words[position - 1];
    return word === undefined || splitWords(answers[position] ?? '').join(' ') !== word;
  });
}

function parse(typed: string): { phrase: string; entropy: Uint8Array } {
  const words = splitWords(typed);
  if (words.length !== RECOVERY_PHRASE_WORDS) {
    throw new RecoveryPhraseError({ kind: 'wordCount', count: words.length });
  }
  const unknown = words.findIndex((word) => !wordlist.includes(word));
  if (unknown !== -1) {
    throw new RecoveryPhraseError({
      kind: 'unknownWord',
      word: words[unknown] ?? '',
      position: unknown + 1,
    });
  }
  const phrase = words.join(' ');
  try {
    return { phrase, entropy: mnemonicToEntropy(phrase, wordlist) };
  } catch {
    // Word count and words are already checked, so only the checksum can be wrong.
    throw new RecoveryPhraseError({ kind: 'badChecksum' });
  }
}

/** How many words are typed so far. */
export const countWords = (typed: string): number => splitWords(typed).length;

function splitWords(typed: string): string[] {
  return typed.toLowerCase().split(/\s+/).filter(Boolean);
}
