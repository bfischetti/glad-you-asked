import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';

import { DATABASE_NAME } from '@/db';
import { notebookDirectory } from '@/db/notebookDirectory';
import { NotificationTaps } from '@/notifications/NotificationTaps';
import { openNotebook } from '@/openNotebook';
import { AppLockGate } from '@/security/AppLockGate';
import { SnackbarHost } from '@/ui/SnackbarHost';

export default function RootLayout() {
  const [directory] = useState(notebookDirectory);
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} directory={directory} onInit={openNotebook}>
      <AppLockGate>
        <SnackbarHost>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="friend/[id]" />
            <Stack.Screen name="archived" />
            <Stack.Screen name="friend/[id]/rename" options={{ presentation: 'modal' }} />
            <Stack.Screen name="write" options={{ presentation: 'modal' }} />
            <Stack.Screen name="meetup/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="meetup/[id]/brief" />
            <Stack.Screen name="meetup/[id]/edit" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="relation"
              options={{ presentation: 'modal', gestureEnabled: false }}
            />
            <Stack.Screen
              name="important-date"
              options={{ presentation: 'modal', gestureEnabled: false }}
            />
            <Stack.Screen
              name="recovery-phrase"
              options={{ presentation: 'modal', gestureEnabled: false }}
            />
            <Stack.Screen
              name="restore"
              options={{ presentation: 'modal', gestureEnabled: false }}
            />
            <Stack.Screen
              name="capture"
              options={{ presentation: 'modal', gestureEnabled: false }}
            />
          </Stack>
          <NotificationTaps />
        </SnackbarHost>
      </AppLockGate>
      <StatusBar style="auto" />
    </SQLiteProvider>
  );
}
