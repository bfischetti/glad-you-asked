import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';

import { notifySoonForTesting } from '@/notifications/reminders';

/**
 * For QA, in dev builds only: brings the notification of the earliest Meetup, or with
 * `kind=date` of the next Important date, forward, so it can be tapped
 * without waiting. Everything else about it is real. See README.
 * `gladyouasked://dev/notify?kind=before&seconds=10`
 */
export default function DevNotifyScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { kind, seconds } = useLocalSearchParams<{ kind?: string; seconds?: string }>();

  useEffect(() => {
    if (!__DEV__) return;
    notifySoonForTesting(
      db,
      kind === 'after' || kind === 'date' ? kind : 'before',
      Number(seconds) || 10,
    )
      .catch((error: unknown) => console.warn('dev/notify:', error))
      .finally(() => router.dismissTo('/'));
  }, [db, kind, router, seconds]);

  return __DEV__ ? null : <Redirect href="/" />;
}
