export type NewNoteParams = {
  friendId: string;
  /** Set when "Write about…" is underneath, to go back to. */
  from?: 'write';
};

export type EditNoteParams = { noteId: string };

export type CaptureMeetupParams = { meetupId: string };

export type ContinueDraftParams = { draftId: string };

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

/** Opens Capture to go on with a Draft. */
export function continueDraftRoute(draftId: string) {
  const params: ContinueDraftParams = { draftId };
  return { pathname: '/capture' as const, params };
}

/** Opens Capture for a new Standalone note, from "Write about…". */
export function writeAboutRoute(friendId: string) {
  const params: NewNoteParams = { friendId, from: 'write' };
  return { pathname: '/capture' as const, params };
}

/** Opens Capture for a new Standalone note, from the Friend's Brief. */
export function addNoteRoute(friendId: string) {
  const params: NewNoteParams = { friendId };
  return { pathname: '/capture' as const, params };
}
