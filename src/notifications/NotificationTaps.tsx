import { useLastNotificationResponse, clearLastNotificationResponse } from 'expo-notifications';
import { usePathname, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { getMeetup } from '@/db/meetups';
import {
  notificationRoute,
  readNotificationData,
  type NotificationRoute,
} from '@/domain/notificationRoute';

/** Screens where something may be typed and not saved yet. */
const isWriting = (pathname: string) =>
  /^\/(capture|write|relation|meetup\/new)$|\/(edit|rename)$/.test(pathname);

/**
 * Opens the right screen when a notification is tapped, also if the tap started the app.
 * Goes inside the root layout, next to the navigator. The app lock (M2) will gate it here.
 */
export function NotificationTaps() {
  const db = useSQLiteContext();
  const router = useRouter();
  const pathname = usePathname();
  const response = useLastNotificationResponse();
  /** The screen on show by the time the Meetup has been read. */
  const current = useRef(pathname);
  /** The phone can report one tap twice: when the app starts, and to the listener. */
  const lastTap = useRef<string | null>(null);

  useEffect(() => {
    current.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!response) return;
    const { date, request } = response.notification;
    // Otherwise reloading the app would open it again.
    clearLastNotificationResponse();
    const tap = `${request.identifier}@${date}`;
    if (lastTap.current === tap) return;
    lastTap.current = tap;
    const data = readNotificationData(request.content.data);
    if (!data) return;

    const open = (route: NotificationRoute) => {
      if (route.screen === 'home') {
        // Nothing to show is no reason to lose what is being written.
        if (!isWriting(current.current)) router.dismissTo('/');
      } else if (route.screen === 'brief') {
        const { friendId: id, name } = route;
        if (current.current === `/friend/${id}`) return;
        router.push({ pathname: '/friend/[id]', params: { id, name } });
      } else {
        const { meetupId: id } = route;
        if (current.current === `/meetup/${id}/brief`) return;
        router.push({ pathname: '/meetup/[id]/brief', params: { id } });
      }
    };
    getMeetup(db, data.meetupId).then(
      (meetup) => open(notificationRoute(data, meetup?.friends ?? [])),
      () => open({ screen: 'home' }),
    );
  }, [db, response, router]);

  return null;
}
