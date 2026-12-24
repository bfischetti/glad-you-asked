import { Stack } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';

import { DATABASE_NAME, initDatabase } from '@/db';
import { notebookDirectory } from '@/db/notebookDirectory';

async function openNotebook(db: SQLiteDatabase): Promise<void> {
  await initDatabase(db);
}

export default function RootLayout() {
  const [directory] = useState(notebookDirectory);
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} directory={directory} onInit={openNotebook}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="write" options={{ presentation: 'modal' }} />
        <Stack.Screen name="capture" options={{ presentation: 'modal', gestureEnabled: false }} />
      </Stack>
      <StatusBar style="auto" />
    </SQLiteProvider>
  );
}
