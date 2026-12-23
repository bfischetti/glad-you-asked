import type { LocalDate } from '@/domain/localDate';

export type CaptureParams = {
  /** Comma-separated, in the order picked. */
  friendIds: string;
  spokeOn: LocalDate;
};

export type EditNoteParams = { noteId: string };

export type CaptureMeetupParams = { meetupId: string };

/** Opens Capture to edit a saved Note. */
export function editNoteRoute(noteId: string) {
  const params: EditNoteParams = { noteId };
  return { pathname: '/capture' as const, params };
}

/** Opens Capture for each Friend at a Meetup, in the order they were added. */
export function captureMeetupRoute(meetupId: string) {
  const params: CaptureMeetupParams = { meetupId };
  return { pathname: '/capture' as const, params };
}

/** Opens Capture for these Friends, in this order. Its params are only made in this file. */
export function captureRoute(friendIds: readonly string[], spokeOn: LocalDate) {
  const params: CaptureParams = { friendIds: friendIds.join(','), spokeOn };
  return { pathname: '/capture' as const, params };
}
