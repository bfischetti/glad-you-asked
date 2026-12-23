import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getReminderPermission, type ReminderPermission } from './permission';

/** Null until known. Read again on return to the app, e.g. from the phone's settings. */
export function useReminderPermission(): ReminderPermission | null {
  const db = useSQLiteContext();
  const [permission, setPermission] = useState<ReminderPermission | null>(null);
  useEffect(() => {
    let mounted = true;
    const read = () => {
      getReminderPermission(db).then(
        (current) => {
          if (mounted) setPermission(current);
        },
        // Unknown: say nothing rather than something wrong.
        () => {},
      );
    };
    read();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [db]);
  return permission;
}
