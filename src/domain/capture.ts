import { daysBetween, type LocalDate } from './localDate';
import { parseBullet, reconcileBulletState, type BulletKind, type BulletState } from './tags';

/** A Bullet as it will be stored for a new Note. */
export interface BulletToSave {
  readonly position: number;
  readonly text: string;
  readonly tags: readonly string[];
  readonly kind: BulletKind;
  readonly state: 'open' | null;
}

/**
 * The Bullets to store from what the owner typed: empty ones dropped, the rest trimmed,
 * numbered in order, with their Tags read from the text and Follow-ups and Situations
 * Open. An empty result means there is no Note to save (it counts as a skip).
 */
export function bulletsToSave(texts: readonly string[]): BulletToSave[] {
  return texts
    .map((text) => text.trim())
    .filter((text) => text !== '')
    .map((text, position) => {
      const { tags, kind } = parseBullet(text);
      const { state } = reconcileBulletState(null, kind);
      return { position, text, tags, kind, state: state as 'open' | null };
    });
}

/** A Bullet in the editor: which stored Bullet it is, or null for a new one. */
export interface EditedBullet {
  readonly id: string | null;
  readonly text: string;
}

export type BulletToUpdate = BulletState & {
  /** Null for a new Bullet. */
  readonly id: string | null;
  readonly position: number;
  readonly text: string;
  readonly tags: readonly string[];
};

/**
 * What to store when a Note is edited. Tags are read from the text again; a Bullet that
 * is still a Follow-up or Situation stays Open or Done as it was.
 */
export function updatedBullets(
  stored: readonly (BulletState & { readonly id: string })[],
  edited: readonly EditedBullet[],
): { bullets: BulletToUpdate[]; removedIds: string[] } {
  const left = new Map(stored.map((bullet) => [bullet.id, bullet]));
  const bullets = edited
    .map(({ id, text }) => ({ id, text: text.trim() }))
    .filter(({ text }) => text !== '')
    .map(({ id, text }, position): BulletToUpdate => {
      const before = id === null ? undefined : left.get(id);
      if (before) left.delete(before.id);
      const { tags, kind } = parseBullet(text);
      const previous =
        before &&
        ({ kind: before.kind, state: before.state, doneAt: before.doneAt } as BulletState);
      return {
        ...reconcileBulletState(previous ?? null, kind),
        id: before?.id ?? null,
        position,
        text,
        tags,
      };
    });
  return { bullets, removedIds: [...left.keys()] };
}

/**
 * The Capture editor: one string per Bullet, and where the cursor is. With text
 * selected, `cursor` is the selection's start and `selectionEnd` its end.
 */
export interface EditorState {
  readonly bullets: readonly string[];
  /** The stored Bullet each one is, when editing a Note. */
  readonly ids?: readonly (string | null)[];
  /** The stored Bullets that are Done. */
  readonly doneIds?: ReadonlySet<string>;
  readonly focus: {
    readonly index: number;
    readonly cursor: number;
    readonly selectionEnd?: number;
  };
}

const endOf = (focus: EditorState['focus']) => Math.max(focus.cursor, focus.selectionEnd ?? 0);

/**
 * Which of two parts of a Bullet is the stored one: the part that has its Follow-up or
 * Situation Tag, so its Done state goes with it; otherwise the first with any text.
 */
function mainPart(first: string, second: string): 0 | 1 {
  const { kind } = parseBullet(`${first} ${second}`);
  const [a, b] = [first, second].map((text) => parseBullet(text).kind);
  if (kind !== null && a !== b) return a === kind ? 0 : 1;
  return first.trim() === '' && second.trim() !== '' ? 1 : 0;
}

/**
 * Which of two joined Bullets goes on: one that is Open, if any, so that joining it to a
 * Done one never hides it; otherwise the main part.
 */
function joinedId(
  parts: readonly [string, string],
  ids: readonly [string | null, string | null],
  doneIds: ReadonlySet<string> | undefined,
): string | null {
  const open = parts.findIndex((text, i) => {
    const id = ids[i] ?? null;
    return parseBullet(text).kind !== null && !(id !== null && doneIds?.has(id));
  });
  return ids[open === -1 ? mainPart(...parts) : open] ?? null;
}

/**
 * Return: split the focused Bullet at the cursor (replacing any selected text); the
 * rest starts a new Bullet below.
 */
export function splitBullet({ bullets, ids, focus }: EditorState): EditorState {
  const text = bullets[focus.index] ?? '';
  const first = text.slice(0, focus.cursor);
  const second = text.slice(endOf(focus));
  const id = ids?.[focus.index] ?? null;
  return {
    bullets: [...bullets.slice(0, focus.index), first, second, ...bullets.slice(focus.index + 1)],
    ids: ids && [
      ...ids.slice(0, focus.index),
      ...(mainPart(first, second) === 0 ? [id, null] : [null, id]),
      ...ids.slice(focus.index + 1),
    ],
    focus: { index: focus.index + 1, cursor: 0 },
  };
}

/**
 * Backspace with the cursor at the start of a Bullet: join it onto the previous one
 * (an empty Bullet simply disappears) and put the cursor at the join. Nothing happens
 * on the first Bullet, or when text is selected (the key deletes the selection).
 */
export function backspaceAtStart(state: EditorState): EditorState {
  const { bullets, ids, doneIds, focus } = state;
  if (focus.index === 0 || focus.cursor !== 0 || endOf(focus) !== 0) return state;
  const previous = bullets[focus.index - 1] ?? '';
  const current = bullets[focus.index] ?? '';
  return {
    bullets: [
      ...bullets.slice(0, focus.index - 1),
      previous + current,
      ...bullets.slice(focus.index + 1),
    ],
    ids: ids && [
      ...ids.slice(0, focus.index - 1),
      joinedId(
        [previous, current],
        [ids[focus.index - 1] ?? null, ids[focus.index] ?? null],
        doneIds,
      ),
      ...ids.slice(focus.index + 1),
    ],
    focus: { index: focus.index - 1, cursor: previous.length },
  };
}

/** A Standalone note's Spoke on can be today or any earlier, real date; never the future. */
export function isAllowedSpokeOn(spokeOn: LocalDate, today: LocalDate): boolean {
  try {
    return daysBetween(spokeOn, today) >= 0;
  } catch {
    return false;
  }
}

/** A TextInput selection: `start === end` is a plain cursor. */
export interface TextSelection {
  readonly start: number;
  readonly end: number;
}

/**
 * Events of one keystroke arrive within a few milliseconds of each other; a human
 * doesn't move the cursor and press Backspace that fast.
 */
export const SAME_KEYSTROKE_MS = 100;

/**
 * Should Backspace join this Bullet onto the previous one? Only when the cursor sits
 * at the start with nothing selected, and this same keystroke didn't just delete
 * text. On Android the text change (and the cursor moving to 0) can arrive *before*
 * the key press, so a change moments ago that started away from 0 means the key
 * already did its work. On iOS the key press comes first, so the cursor is still
 * past the letter and the first check is enough.
 */
export function mergesOnBackspace({
  selection,
  lastChange,
  now,
}: {
  selection: TextSelection;
  /** The latest text change in this Bullet, with the selection just before it. */
  lastChange: { at: number; selectionBefore: TextSelection } | null;
  now: number;
}): boolean {
  if (selection.start !== 0 || selection.end !== 0) return false;
  if (lastChange && now - lastChange.at < SAME_KEYSTROKE_MS) {
    const before = lastChange.selectionBefore;
    return before.start === 0 && before.end === 0;
  }
  return true;
}
