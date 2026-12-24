import { lastInTouchBucket } from '@/domain/lastInTouch';
import { daysBetween, type LocalDate } from '@/domain/localDate';

import { t } from '.';
import { formatLocalDate, formatRelativeDay, type FormatContext } from './format';

/** The Spoke on chip: "Today", "Yesterday", then "12 Dec" (with the year if not this one). */
export function spokeOnLabel(spokeOn: LocalDate, today: LocalDate, ctx: FormatContext): string {
  const days = daysBetween(spokeOn, today);
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.yesterday');
  return formatLocalDate(spokeOn, ctx);
}

/** A Friend row's second line: "in touch 3 weeks ago", "no notes yet", or both. */
export function friendDetail(
  friend: { readonly lastInTouch: LocalDate | null; readonly hasNotes: boolean },
  today: LocalDate,
): string {
  if (friend.lastInTouch === null) return t('date.noNotesYet');
  const relative = formatRelativeDay(lastInTouchBucket(friend.lastInTouch, today));
  return friend.hasNotes ? t('date.inTouch', { relative }) : t('date.inTouchNoNotes', { relative });
}

/**
 * What the snackbar says after Capture for `friends` Friends, of whom `saved` got a Note.
 * Null when none did.
 */
export function notesSavedMessage(saved: number, friends: number): string | null {
  if (saved === 0) return null;
  return friends === 1 ? t('snackbar.noteSaved') : t('snackbar.notesSaved', { count: saved });
}
