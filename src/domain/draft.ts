import type { EditedBullet } from './capture';
import type { LocalDate } from './localDate';

/** What a Draft was started for. Each has at most one, and only opening the same one brings it back. */
export interface DraftOf {
  readonly friendId: string;
  /** The saved Note being edited. */
  readonly noteId: string | null;
  /** For a new Note about the Friend at this Meetup. With neither, it's a new Standalone note. */
  readonly meetupId: string | null;
}

export interface DraftContent {
  readonly spokeOn: LocalDate;
  readonly bullets: readonly EditedBullet[];
}

export interface Draft extends DraftOf, DraftContent {
  readonly id: string;
  readonly changedAt: Date;
}

interface Typed {
  readonly spokeOn: LocalDate;
  readonly texts: readonly string[];
}

export const hasText = (texts: readonly string[]) => texts.some((text) => text.trim() !== '');

/**
 * Whether leaving Capture would lose something, which is also when there is a Draft. For a new
 * Note that takes text: a date alone isn't enough. For a saved one, any change will do.
 */
export function hasUnsaved(typed: Typed, saved: Typed | null): boolean {
  if (saved === null) return hasText(typed.texts);
  return (
    typed.spokeOn !== saved.spokeOn ||
    typed.texts.length !== saved.texts.length ||
    typed.texts.some((text, i) => text !== saved.texts[i])
  );
}

/** A Draft whose text was all cleared opens with one empty Bullet, not with as many as it had. */
export function bulletsToKeep(bullets: readonly EditedBullet[]): readonly EditedBullet[] {
  if (hasText(bullets.map(({ text }) => text))) return bullets;
  return [{ id: bullets[0]?.id ?? null, text: '' }];
}
