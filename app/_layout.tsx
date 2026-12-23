import { Stack } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';

import { DATABASE_NAME, initDatabase } from '@/db';
import { notebookDirectory } from '@/db/notebookDirectory';
import { SnackbarHost } from '@/ui/SnackbarHost';

async function openNotebook(db: SQLiteDatabase): Promise<void> {
  await initDatabase(db);
}

export default function RootLayout() {
  const [directory] = useState(notebookDirectory);
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} directory={directory} onInit={openNotebook}>
      <SnackbarHost>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="friend/[id]" />
          <Stack.Screen name="write" options={{ presentation: 'modal' }} />
          <Stack.Screen name="meetup/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="meetup/[id]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="capture" options={{ presentation: 'modal', gestureEnabled: false }} />
        </Stack>
      </SnackbarHost>
      <StatusBar style="auto" />
    </SQLiteProvider>
  );
}
