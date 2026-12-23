import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import {
  getNotificationTimings,
  setNotificationTiming,
  type NotificationTimings,
} from '@/db/settings';

/**
 * The stored notification timings, re-read whenever the screen gets focus; null until the
 * first read. `choose` shows the new value at once and goes back to the old one if saving fails.
 */
export function useNotificationTimings() {
  const db = useSQLiteContext();
  const [timings, setTimings] = useState<NotificationTimings | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      getNotificationTimings(db).then(
        (stored) => {
          if (focused) setTimings(stored);
        },
        (error: unknown) => {
          // Rethrown while rendering, so the route's error boundary shows it.
          setTimings(() => {
            throw error;
          });
        },
      );
      return () => {
        focused = false;
      };
    }, [db]),
  );

  const choose = async <K extends keyof NotificationTimings>(
    kind: K,
    timing: NotificationTimings[K],
  ) => {
    if (timings === null || timings[kind] === timing) return;
    const previous = timings[kind];
    setSaveFailed(false);
    setTimings({ ...timings, [kind]: timing });
    try {
      await setNotificationTiming(db, kind, timing);
    } catch {
      setTimings((now) => (now?.[kind] === timing ? { ...now, [kind]: previous } : now));
      setSaveFailed(true);
    }
  };

  return { timings, choose, saveFailed, dismissSaveFailed: () => setSaveFailed(false) };
}
