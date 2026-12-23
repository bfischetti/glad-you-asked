import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

import {
  deriveSnapshotKey,
  generateRecoveryPhrase,
  parseRecoveryPhrase,
  pickConfirmationPositions,
  RecoveryPhraseError,
  wrongConfirmationPositions,
  type RandomBytes,
  type RecoveryPhraseProblem,
} from '../recoveryPhrase';

/** A random source that hands out the given bytes in order, and fails when they run out. */
function scripted(...bytes: number[]): RandomBytes {
  let used = 0;
  return (length) => {
    if (used + length > bytes.length) throw new Error('Ran out of scripted random bytes');
    used += length;
    return Uint8Array.from(bytes.slice(used - length, used));
  };
}

// From the published BIP39 test vectors.
const ENTROPY = '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f';
const PHRASE = 'legal winner thank year wave sausage worth useful legal winner thank yellow';

describe('generateRecoveryPhrase', () => {
  it('turns 16 random bytes into 12 BIP39 English words', () => {
    const randomBytes = jest.fn((_length: number) => hexToBytes(ENTROPY));
    expect(generateRecoveryPhrase(randomBytes)).toBe(PHRASE);
    expect(randomBytes.mock.calls).toEqual([[16]]);
  });

  it('refuses a random source that returns the wrong number of bytes', () => {
    expect(() => generateRecoveryPhrase(() => new Uint8Array(32))).toThrow(/16/);
  });
});

describe('parseRecoveryPhrase', () => {
  const problemOf = (typed: string): RecoveryPhraseProblem => {
    try {
      parseRecoveryPhrase(typed);
    } catch (error) {
      if (error instanceof RecoveryPhraseError) return error.problem;
      throw error;
    }
    throw new Error('Expected the phrase to be rejected');
  };

  it('normalises spaces, capitals and line breaks', () => {
    const typed = `  Legal WINNER thank\tyear\nwave sausage\r\nworth   useful legal winner thank yellow\n`;
    expect(parseRecoveryPhrase(typed)).toBe(PHRASE);
  });

  it('names a word that is not in the list and where it is', () => {
    expect(problemOf(PHRASE.replace('year', 'Yeer'))).toEqual({
      kind: 'unknownWord',
      word: 'yeer',
      position: 4,
    });
  });

  it('reports a wrong number of words', () => {
    expect(problemOf('legal winner thank')).toEqual({ kind: 'wordCount', count: 3 });
    expect(problemOf(`${PHRASE} legal`)).toEqual({ kind: 'wordCount', count: 13 });
    expect(problemOf(' \n ')).toEqual({ kind: 'wordCount', count: 0 });
  });

  it('reports a bad checksum when every word is real', () => {
    expect(problemOf(PHRASE.replace('yellow', 'year'))).toEqual({ kind: 'badChecksum' });
    expect(problemOf(PHRASE.replace('legal winner', 'winner legal'))).toEqual({
      kind: 'badChecksum',
    });
  });

  it('never puts the typed words in the error message, which may be logged', () => {
    expect(() => parseRecoveryPhrase(PHRASE.replace('year', 'yeer'))).toThrow(
      expect.objectContaining({ message: expect.not.stringMatching(/yeer|legal/) }),
    );
  });
});

it('keeps the typed word out of a logged or serialised error object', () => {
  const error = new RecoveryPhraseError({ kind: 'unknownWord', word: 'yeer', position: 4 });
  expect(error.problem).toEqual({ kind: 'unknownWord', word: 'yeer', position: 4 });
  expect(Object.keys(error)).not.toContain('problem');
  const { inspect } = jest.requireActual<{ inspect: (value: unknown) => string }>('node:util');
  expect(inspect(error)).not.toContain('yeer');
  expect(JSON.stringify({ ...error })).not.toContain('yeer');
});

describe('pickConfirmationPositions', () => {
  it('returns 3 positions in ascending order', () => {
    expect(pickConfirmationPositions(scripted(11, 0, 5))).toEqual([1, 6, 12]);
  });

  it('draws again on a repeat', () => {
    expect(pickConfirmationPositions(scripted(4, 4, 16, 2, 9))).toEqual([3, 5, 10]);
  });

  it('skips bytes that would favour some positions', () => {
    // 252 is the largest multiple of 12 in a byte; 252–255 would make 1–4 more likely.
    expect(pickConfirmationPositions(scripted(252, 255, 251, 7, 0))).toEqual([1, 8, 12]);
  });
});

describe('wrongConfirmationPositions', () => {
  const positions = [2, 4, 12];

  it('is empty when all 3 words match, however they are typed', () => {
    const answers = { 2: 'winner', 4: ' Year ', 12: 'YELLOW\n' };
    expect(wrongConfirmationPositions(PHRASE, positions, answers)).toEqual([]);
  });

  it('lists the positions to retry, missing answers included', () => {
    expect(wrongConfirmationPositions(PHRASE, positions, { 2: 'winner', 4: 'wave' })).toEqual([
      4, 12,
    ]);
    expect(
      wrongConfirmationPositions(PHRASE, positions, { 2: '', 4: 'year', 12: 'yellow' }),
    ).toEqual([2]);
  });
});

describe('deriveSnapshotKey', () => {
  // Computed with Node's own crypto.hkdfSync, not with the code under test. If these change,
  // existing encrypted Snapshots can no longer be read.
  it.each([
    [PHRASE, 'e85a8b4ed28e1fbe704cec0dc0498db6396b90dddae2dd09a2d4d70b026d2eb9'],
    [
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
      '3b0e08e330b80abe50d969e34e92192c41d4cbad32199a00773df684bf31140b',
    ],
  ])('matches the fixed vector for "%s"', (phrase, key) => {
    expect(bytesToHex(deriveSnapshotKey(phrase))).toBe(key);
  });

  it('gives the same key however the phrase is typed', () => {
    expect(deriveSnapshotKey(` ${PHRASE.toUpperCase()} `)).toEqual(deriveSnapshotKey(PHRASE));
  });

  it('rejects an invalid phrase', () => {
    expect(() => deriveSnapshotKey('legal winner')).toThrow(RecoveryPhraseError);
  });
});
