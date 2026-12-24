type Listener = (friendId: string) => void;

let listener: Listener | null = null;

/** Sets what happens when a Friend's Follow-ups may have changed. One listener at a time. */
export function onFollowUpsChanged(next: Listener | null): void {
  listener = next;
}

/**
 * Every repository function that adds, edits or deletes a Friend's Bullets, or ticks one,
 * calls this once its transaction is saved, so Meetup reminders show the right count.
 */
export function followUpsChanged(friendId: string): void {
  listener?.(friendId);
}
