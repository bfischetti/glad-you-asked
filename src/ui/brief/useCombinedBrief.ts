import { listBriefNotes } from '@/db/brief';
import { getFriend, type FriendListItem } from '@/db/friends';
import { getMeetup, type Meetup } from '@/db/meetups';
import type { BriefNote } from '@/domain/brief';

import { useTickableNotes, type NotesSource } from './useTickableNotes';

interface CombinedBriefData {
  meetup: Meetup;
  /** In the order they were added to the Meetup. */
  attendees: { friend: FriendListItem; notes: BriefNote[] }[];
}

const source: NotesSource<CombinedBriefData> = {
  read: async (db, meetupId) => {
    const meetup = await getMeetup(db, meetupId);
    if (!meetup) return null;
    const attendees = await Promise.all(
      meetup.friends.map(async ({ id }) => {
        const friend = await getFriend(db, id);
        return friend ? [{ friend, notes: await listBriefNotes(db, id) }] : [];
      }),
    );
    return { meetup, attendees: attendees.flat() };
  },
  notes: ({ attendees }) => attendees.flatMap(({ notes }) => notes),
  mapNotes: (data, change) => ({
    ...data,
    attendees: data.attendees.map((attendee) => ({ ...attendee, notes: change(attendee.notes) })),
  }),
};

/** A Meetup with what is open for each of its Friends. */
export const useCombinedBrief = (meetupId: string) => useTickableNotes(source, meetupId);
