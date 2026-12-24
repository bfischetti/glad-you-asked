import { daysBetween, type LocalDate } from './localDate';
import { isFixedTag, parseBullet, type BulletState } from './tags';

/** An Open Follow-up fades once its Note's Spoke on date is more than this many days ago. */
export const FADED_AFTER_DAYS = 90;
/** Notes shown in full when the Brief opens. */
export const FIRST_PAGE_NOTES = 3;
/** Notes added by each "show more". */
export const MORE_PAGE_NOTES = 10;

/** A Bullet as stored. Tags are read from its text, so they aren't part of the input. */
export type BriefBullet = BulletState & {
  readonly id: string;
  readonly position: number;
  readonly text: string;
};

export interface BriefNote {
  readonly id: string;
  readonly spokeOn: LocalDate;
  /** ISO-8601 UTC timestamp; only settles the order of Notes with the same Spoke on date. */
  readonly writtenAt: string;
  /** Where the Meetup was, for a Note written for one that has a place. */
  readonly place?: string | null;
  readonly bullets: readonly BriefBullet[];
}

/** An Open Follow-up or Situation, as listed in a Brief or Combined brief. */
export interface OpenItem {
  readonly bulletId: string;
  readonly noteId: string;
  readonly text: string;
  readonly spokeOn: LocalDate;
  readonly sensitive: boolean;
  /** Always false for a Situation. */
  readonly faded: boolean;
}

export interface OpenItems {
  readonly followUps: OpenItem[];
  readonly situations: OpenItem[];
}

export type ShownBullet = BriefBullet & { readonly sensitive: boolean };
export type ShownNote = Omit<BriefNote, 'bullets'> & { readonly bullets: ShownBullet[] };

export interface NotesPage {
  /** Most recent first. */
  readonly notes: ShownNote[];
  readonly hasMore: boolean;
}

export interface Brief<Relation> extends OpenItems {
  readonly relations: readonly Relation[];
  /** Free-form Tags that can filter this Friend's Notes, most used first. */
  readonly filterTags: string[];
  /** The first page; the following ones come from `briefNotesPage`. */
  readonly notes: NotesPage;
}

export interface BriefInput<Relation> {
  /** All of the Friend's Notes, in any order. */
  readonly notes: readonly BriefNote[];
  readonly relations: readonly Relation[];
  readonly today: LocalDate;
  /** Filters the Notes only; the open lists always cover every Note. */
  readonly tag?: string | null;
}

export function assembleBrief<Relation>({
  notes,
  relations,
  today,
  tag = null,
}: BriefInput<Relation>): Brief<Relation> {
  return {
    ...openItems(notes, today),
    relations,
    filterTags: filterTags(notes),
    notes: briefNotesPage(notes, { tag }),
  };
}

/** One page of a Friend's Notes. Page 0 holds the first 3, every later page the next 10. */
export function briefNotesPage(
  notes: readonly BriefNote[],
  { page = 0, tag = null }: { readonly page?: number; readonly tag?: string | null } = {},
): NotesPage {
  const matching = tag === null ? notes : notes.filter((note) => hasTag(note, tag));
  const start = page === 0 ? 0 : FIRST_PAGE_NOTES + (page - 1) * MORE_PAGE_NOTES;
  const end = FIRST_PAGE_NOTES + page * MORE_PAGE_NOTES;
  return {
    notes: newestFirst(matching).slice(start, end).map(toShownNote),
    hasMore: matching.length > end,
  };
}

export interface CombinedBriefInput<Friend> {
  /** In the order they were added to the Meetup. */
  readonly attendees: readonly { readonly friend: Friend; readonly notes: readonly BriefNote[] }[];
  readonly today: LocalDate;
}

export interface CombinedBriefSection<Friend> extends OpenItems {
  readonly friend: Friend;
}

export function assembleCombinedBrief<Friend>({
  attendees,
  today,
}: CombinedBriefInput<Friend>): CombinedBriefSection<Friend>[] {
  return attendees.map(({ friend, notes }) => ({ friend, ...openItems(notes, today) }));
}

function openItems(notes: readonly BriefNote[], today: LocalDate): OpenItems {
  const followUps: OpenItem[] = [];
  const situations: OpenItem[] = [];
  for (const note of newestFirst(notes)) {
    const old = daysBetween(note.spokeOn, today) > FADED_AFTER_DAYS;
    for (const bullet of byPosition(note.bullets)) {
      if (bullet.state !== 'open') continue;
      const isFollowUp = bullet.kind === 'followup';
      (isFollowUp ? followUps : situations).push({
        bulletId: bullet.id,
        noteId: note.id,
        text: bullet.text,
        spokeOn: note.spokeOn,
        sensitive: parseBullet(bullet.text).sensitive,
        faded: isFollowUp && old,
      });
    }
  }
  return { followUps, situations };
}

function filterTags(notes: readonly BriefNote[]): string[] {
  const uses = new Map<string, number>();
  for (const { bullets } of notes) {
    for (const { text } of bullets) {
      for (const tag of parseBullet(text).tags) {
        if (!isFixedTag(tag)) uses.set(tag, (uses.get(tag) ?? 0) + 1);
      }
    }
  }
  return [...uses]
    .sort(([tagA, usesA], [tagB, usesB]) => usesB - usesA || tagA.localeCompare(tagB))
    .map(([tag]) => tag);
}

function hasTag(note: BriefNote, tag: string): boolean {
  return note.bullets.some(({ text }) => parseBullet(text).tags.includes(tag));
}

function toShownNote(note: BriefNote): ShownNote {
  return {
    ...note,
    bullets: byPosition(note.bullets).map((bullet) => ({
      ...bullet,
      sensitive: parseBullet(bullet.text).sensitive,
    })),
  };
}

/** Spoke on descending, then written_at descending. Both sort as text. */
function newestFirst(notes: readonly BriefNote[]): BriefNote[] {
  return [...notes].sort(
    (a, b) => descending(a.spokeOn, b.spokeOn) || descending(a.writtenAt, b.writtenAt),
  );
}

function descending(a: string, b: string): number {
  return a === b ? 0 : a > b ? -1 : 1;
}

function byPosition(bullets: readonly BriefBullet[]): BriefBullet[] {
  return [...bullets].sort((a, b) => a.position - b.position);
}
