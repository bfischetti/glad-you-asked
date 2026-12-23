import type { NotificationData } from './notificationText';

/** Where a tapped notification leads. */
export type NotificationRoute =
  | { readonly screen: 'home' }
  | { readonly screen: 'brief'; readonly friendId: string; readonly name: string }
  | { readonly screen: 'combinedBrief'; readonly meetupId: string };

/** The payload of one of our notifications; null for anything else. */
export function readNotificationData(payload: unknown): NotificationData | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { kind, meetupId } = payload as Record<string, unknown>;
  if (kind !== 'before' && kind !== 'after') return null;
  return typeof meetupId === 'string' && meetupId !== '' ? { kind, meetupId } : null;
}

/**
 * The before notification leads to what to read: the Brief for one Friend, the Combined brief
 * for several. `friends` are the ones attending now, none if the Meetup is gone: then it's
 * home. So is the after notification, until it opens Capture (#28).
 */
export function notificationRoute(
  { kind, meetupId }: NotificationData,
  friends: readonly { readonly id: string; readonly name: string }[],
): NotificationRoute {
  const [first, ...others] = friends;
  if (kind === 'after' || !first) return { screen: 'home' };
  return others.length === 0
    ? { screen: 'brief', friendId: first.id, name: first.name }
    : { screen: 'combinedBrief', meetupId };
}
