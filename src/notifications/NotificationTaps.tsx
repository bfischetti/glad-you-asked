import { useLastNotificationResponse, clearLastNotificationResponse } from 'expo-notifications';
import { usePathname, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';

import { getFriend } from '@/db/friends';
import { getMeetup } from '@/db/meetups';
import {
  dateNotificationRoute,
  notificationRoute,
  readNotificationData,
  type NotificationRoute,
} from '@/domain/notificationRoute';
import { keepCovered, useIsCovered } from '@/security/appLock';
import { briefDatesRoute } from '@/ui/briefRoute';
import { captureMeetupRoute } from '@/ui/captureRoute';

/** The phone's own animation of a screen opening. */
const SCREEN_OPENS_MS = 500;

/**
 * Screens where something may be typed and not saved yet, that show the Recovery phrase, or that
 * replace the notebook.
 */
const isWriting = (pathname: string) =>
  /^\/(capture|write|relation|important-date|meetup\/new|recovery-phrase(\/.+)?|restore(\/.+)?|settings\/backup\/phrase)$|\/(edit|rename)$/.test(
    pathname,
  );

/**
 * Opens the right screen when a notification is tapped, also if the tap started the app. While
 * the owner is writing, the tap waits until that form closes: nothing may open on top of it. With
 * App lock it also waits until the owner is back and has unlocked, and the lock screen stays up
 * until the right screen is there.
 * Goes inside the root layout, next to the navigator.
 */
export function NotificationTaps() {
  const db = useSQLiteContext();
  const router = useRouter();
  const pathname = usePathname();
  const covered = useIsCovered();
  const writing = isWriting(pathname);
  /** Stays until it is cleared below, so it is also what holds a waiting tap. */
  const response = useLastNotificationResponse();
  /** The screen on show by the time the notebook has been read. */
  const current = useRef(pathname);
  /** The phone can report one tap twice: when the app starts, and to the listener. */
  const lastTap = useRef<string | null>(null);

  useEffect(() => {
    current.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!response || writing || covered) return;
    const { date, request } = response.notification;
    const tap = `${request.identifier}@${date}`;
    const data = readNotificationData(request.content.data);
    if (lastTap.current === tap || !data) {
      clearLastNotificationResponse();
      return;
    }

    let cancelled = false;
    let opened = false;
    const uncover = keepCovered();
    const open = (route: NotificationRoute) => {
      // A form opened, or another notification was tapped, while the notebook was being read.
      if (cancelled) return;
      lastTap.current = tap;
      opened = true;
      setTimeout(uncover, SCREEN_OPENS_MS);
      // Otherwise reloading the app would open it again.
      clearLastNotificationResponse();
      if (route.screen === 'home') {
        router.dismissTo('/');
      } else if (route.screen === 'brief') {
        const { friendId: id, name } = route;
        if (current.current === `/friend/${id}`) return;
        router.push({ pathname: '/friend/[id]', params: { id, name } });
      } else if (route.screen === 'briefDates') {
        const { friendId: id, name } = route;
        const brief = briefDatesRoute({ id, name });
        // Already open: it only has to scroll.
        if (current.current === `/friend/${id}`) router.setParams(brief.params);
        else router.push(brief);
      } else if (route.screen === 'capture') {
        router.push(captureMeetupRoute(route.meetupId));
      } else {
        const { meetupId: id } = route;
        if (current.current === `/meetup/${id}/brief`) return;
        router.push({ pathname: '/meetup/[id]/brief', params: { id } });
      }
    };
    const route =
      data.kind === 'date'
        ? getFriend(db, data.friendId).then(dateNotificationRoute)
        : getMeetup(db, data.meetupId).then((meetup) =>
            notificationRoute(data, meetup, new Date()),
          );
    route.then(open, () => open({ screen: 'home' }));
    return () => {
      cancelled = true;
      if (!opened) uncover();
    };
  }, [covered, db, response, router, writing]);

  return null;
}
