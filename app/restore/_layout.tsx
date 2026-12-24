import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler } from 'react-native';

import { RestoreContext } from '@/restore/restoreContext';
import { useRestore } from '@/restore/useRestore';

/** Restore from backup (docs/design/screens/13): choose a backup, then its words if encrypted. */
export default function RestoreLayout() {
  const restore = useRestore();
  const { back, working } = restore;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  return (
    <RestoreContext value={restore}>
      <Stack screenOptions={{ headerShown: false, gestureEnabled: working === null }} />
    </RestoreContext>
  );
}
