import { toLocalDate } from './localDate';
import type { NotificationData } from './notificationText';

/** Where a tapped notification leads. */
export type NotificationRoute =
  | { readonly screen: 'home' }
  | { readonly screen: 'brief'; readonly friendId: string; readonly name: string }
  | { readonly screen: 'combinedBrief'; readonly meetupId: string }
  | { readonly screen: 'capture'; readonly meetupId: string };

/** The payload of one of our notifications; null for anything else. */
export function readNotificationData(payload: unknown): NotificationData | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { kind, meetupId } = payload as Record<string, unknown>;
  if (kind !== 'before' && kind !== 'after') return null;
  return typeof meetupId === 'string' && meetupId !== '' ? { kind, meetupId } : null;
}

/**
 * The before notification leads to what to read: the Brief for one Friend, the Combined brief
 * for several. The after notification leads to Capture, for each Friend in turn.
 *
 * `meetup` is as it is now, null if it is gone: then it's home. So it is after a Meetup that was
 * since moved to a later day, as there is nothing to remember yet.
 */
export function notificationRoute(
  { kind, meetupId }: NotificationData,
  meetup: {
    readonly startsAt: Date;
    readonly friends: readonly { readonly id: string; readonly name: string }[];
  } | null,
  now: Date,
): NotificationRoute {
  const [first, ...others] = meetup?.friends ?? [];
  if (!meetup || !first) return { screen: 'home' };
  if (kind === 'after') {
    return toLocalDate(meetup.startsAt) > toLocalDate(now)
      ? { screen: 'home' }
      : { screen: 'capture', meetupId };
  }
  return others.length === 0
    ? { screen: 'brief', friendId: first.id, name: first.name }
    : { screen: 'combinedBrief', meetupId };
}
