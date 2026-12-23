import type { EditorState } from './capture';
import { FIXED_TAGS, isFixedTag, parseBullet } from './tags';

/** How many free-form Tags are offered as chips, after the fixed ones. */
export const FREE_FORM_CHIPS = 8;

/** How many Bullets use a Tag. */
export interface TagUses {
  readonly tag: string;
  readonly uses: number;
}

/** The Tags offered while writing: the fixed ones, then the most used free-form ones. */
export function chipTags(uses: readonly TagUses[]): string[] {
  const freeForm = uses
    .filter(({ tag }) => !isFixedTag(tag))
    .sort((a, b) => b.uses - a.uses || a.tag.localeCompare(b.tag))
    .slice(0, FREE_FORM_CHIPS)
    .map(({ tag }) => tag);
  return [...FIXED_TAGS, ...freeForm];
}

/**
 * Tapping a chip: put the Tag at the cursor of the focused Bullet (after any selected
 * text), with a space on each side, and the cursor after it. Nothing happens if the Bullet already has the Tag.
 */
export function insertTag(state: EditorState, tag: string): EditorState {
  const { bullets, focus } = state;
  const text = bullets[focus.index] ?? '';
  if (parseBullet(text).tags.includes(tag)) return state;

  const position = Math.max(focus.cursor, focus.selectionEnd ?? 0);
  const before = text.slice(0, position);
  const after = text.slice(position);
  const inserted = `${before === '' || /\s$/.test(before) ? '' : ' '}#${tag}`;
  // A space that is already there is the one after the Tag; the cursor moves past it.
  const next = before + inserted + (/^\s/.test(after) ? '' : ' ') + after;
  return {
    ...state,
    bullets: bullets.map((bullet, i) => (i === focus.index ? next : bullet)),
    focus: { index: focus.index, cursor: before.length + inserted.length + 1 },
  };
}
