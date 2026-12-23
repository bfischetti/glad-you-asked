import { daysBetween, toLocalDate, type LocalDate } from './localDate';

export interface LastInTouchInput {
  /** Start of every Meetup the Friend attends, past or future, with or without a Note. */
  readonly attendedMeetupStarts: readonly Date[];
  /**
   * Spoke on dates of the Friend's Standalone notes. Notes tied to a Meetup are left
   * out: their Meetup already counts.
   */
  readonly standaloneNoteSpokeOn: readonly LocalDate[];
  readonly now: Date;
}

/** The latest date the owner was in touch with a Friend, or null if there is none. */
export function lastInTouch({
  attendedMeetupStarts,
  standaloneNoteSpokeOn,
  now,
}: LastInTouchInput): LocalDate | null {
  const pastMeetupDates = attendedMeetupStarts
    .filter((start) => start.getTime() < now.getTime())
    .map(toLocalDate);
  return [...pastMeetupDates, ...standaloneNoteSpokeOn].reduce<LocalDate | null>(
    (latest, date) => (latest === null || date > latest ? date : latest),
    null,
  );
}

/** How long ago a Last in touch date was, ready to be turned into copy. */
export type LastInTouchBucket =
  | { readonly unit: 'today' }
  | { readonly unit: 'yesterday' }
  | { readonly unit: 'days' | 'weeks' | 'months' | 'years'; readonly count: number };

const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30;
const DAYS_PER_YEAR = 365;

export function lastInTouchBucket(date: LocalDate, today: LocalDate): LastInTouchBucket {
  const days = daysBetween(date, today);
  // A date can be ahead of today when the phone moves to a timezone further west.
  if (days <= 0) return { unit: 'today' };
  if (days === 1) return { unit: 'yesterday' };
  if (days < DAYS_PER_WEEK) return { unit: 'days', count: days };
  if (days < DAYS_PER_MONTH) return { unit: 'weeks', count: Math.floor(days / DAYS_PER_WEEK) };
  if (days < DAYS_PER_YEAR) return { unit: 'months', count: Math.floor(days / DAYS_PER_MONTH) };
  return { unit: 'years', count: Math.floor(days / DAYS_PER_YEAR) };
}

export interface HomeFriend {
  readonly name: string;
  readonly archived: boolean;
  readonly lastInTouch: LocalDate | null;
}

/**
 * Friends in home order: most recently in touch first, those with no Last in touch at
 * the bottom, ties by name. Archived friends are left out.
 */
export function orderFriendsForHome<T extends HomeFriend>(friends: readonly T[]): T[] {
  return friends.filter((friend) => !friend.archived).sort(compareFriends);
}

/** Archived friends for their own list, in the same order as home. */
export function orderArchivedFriends<T extends HomeFriend>(friends: readonly T[]): T[] {
  return friends.filter((friend) => friend.archived).sort(compareFriends);
}

function compareFriends(a: HomeFriend, b: HomeFriend): number {
  return compareLastInTouch(a.lastInTouch, b.lastInTouch) || compareNames(a.name, b.name);
}

function compareLastInTouch(a: LocalDate | null, b: LocalDate | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a > b ? -1 : 1;
}

/** Device-locale order ignoring accents and case, which only settle otherwise equal names. */
function compareNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' }) || a.localeCompare(b);
}
