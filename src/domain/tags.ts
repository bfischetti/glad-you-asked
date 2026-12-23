/** Tags with built-in behaviour. ASCII, never translated. Any other Tag is free-form. */
export const FIXED_TAGS = ['followup', 'situation', 'sensitive'] as const;

export type FixedTag = (typeof FIXED_TAGS)[number];

/** What a Bullet is tracked as; `null` for a plain Bullet. */
export type BulletKind = 'followup' | 'situation' | null;

export type ParsedBullet = {
  /** Lowercase, without the `#`, once each, in first-appearance order. */
  tags: string[];
  kind: BulletKind;
  sensitive: boolean;
};

/** Open/Done tracking of a Bullet, as stored. `doneAt` is an ISO-8601 UTC timestamp. */
export type BulletState =
  | { kind: null; state: null; doneAt: null }
  | { kind: 'followup' | 'situation'; state: 'open'; doneAt: null }
  | { kind: 'followup' | 'situation'; state: 'done'; doneAt: string };

/**
 * `#` at the start or after whitespace, then letters (with their combining marks), digits, `_` or
 * `-`. A trailing `-` is punctuation ("#work- busy"), so the last character can't be one.
 * A combining mark can't come first: the keycap emoji is `#` plus two marks.
 */
export const TAG_PATTERN = /(?:^|\s)#(?!\p{M})([\p{L}\p{M}\p{Nd}_-]*[\p{L}\p{M}\p{Nd}_])/gu;

export function isFixedTag(tag: string): tag is FixedTag {
  return (FIXED_TAGS as readonly string[]).includes(tag);
}

/** Reads a Bullet's Tags from its text, which is their only source of truth. */
export function parseBullet(text: string): ParsedBullet {
  const found = new Set<string>();
  for (const match of text.normalize('NFC').matchAll(TAG_PATTERN)) {
    if (match[1]) found.add(match[1].toLowerCase());
  }
  return {
    tags: [...found],
    kind: found.has('followup') ? 'followup' : found.has('situation') ? 'situation' : null,
    sensitive: found.has('sensitive'),
  };
}

/**
 * The state to store after a Bullet's text is re-parsed on save. Pass `null` as `previous` for a
 * new Bullet.
 */
export function reconcileBulletState(
  previous: BulletState | null,
  nextKind: BulletKind,
): BulletState {
  if (nextKind === null) return { kind: null, state: null, doneAt: null };
  if (previous === null || previous.kind === null) {
    return { kind: nextKind, state: 'open', doneAt: null };
  }
  return { ...previous, kind: nextKind };
}
