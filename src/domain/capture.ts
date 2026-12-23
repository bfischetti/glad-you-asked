import { daysBetween, type LocalDate } from './localDate';
import { parseBullet, reconcileBulletState, type BulletKind } from './tags';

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

/**
 * The Capture editor: one string per Bullet, and where the cursor is. With text
 * selected, `cursor` is the selection's start and `selectionEnd` its end.
 */
export interface EditorState {
  readonly bullets: readonly string[];
  readonly focus: {
    readonly index: number;
    readonly cursor: number;
    readonly selectionEnd?: number;
  };
}

const endOf = (focus: EditorState['focus']) => Math.max(focus.cursor, focus.selectionEnd ?? 0);

/**
 * Return: split the focused Bullet at the cursor (replacing any selected text); the
 * rest starts a new Bullet below.
 */
export function splitBullet({ bullets, focus }: EditorState): EditorState {
  const text = bullets[focus.index] ?? '';
  return {
    bullets: [
      ...bullets.slice(0, focus.index),
      text.slice(0, focus.cursor),
      text.slice(endOf(focus)),
      ...bullets.slice(focus.index + 1),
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
  const { bullets, focus } = state;
  if (focus.index === 0 || focus.cursor !== 0 || endOf(focus) !== 0) return state;
  const previous = bullets[focus.index - 1] ?? '';
  return {
    bullets: [
      ...bullets.slice(0, focus.index - 1),
      previous + (bullets[focus.index] ?? ''),
      ...bullets.slice(focus.index + 1),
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
