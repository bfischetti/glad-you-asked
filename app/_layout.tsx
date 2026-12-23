import { Stack } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { DATABASE_NAME, initDatabase } from '@/db';

async function openNotebook(db: SQLiteDatabase): Promise<void> {
  await initDatabase(db);
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={openNotebook}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </SQLiteProvider>
  );
}
