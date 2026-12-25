import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFriend, type FriendListItem } from '@/db/friends';
import {
  addImportantDate,
  listImportantDates,
  removeImportantDate,
  updateImportantDate,
  type ImportantDate,
} from '@/db/importantDates';
import { t } from '@/i18n';
import { refreshDateReminders, scheduleDateReminder } from '@/notifications/reminders';
import { useTheme } from '@/theme/useTheme';
import type { ImportantDateParams } from '@/ui/dates/dateRoute';
import { ImportantDateForm } from '@/ui/dates/ImportantDateForm';
import { ModalHeader } from '@/ui/ModalHeader';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { useSnackbar } from '@/ui/SnackbarHost';

type Load =
  | 'loading'
  | 'failed'
  | { friend: FriendListItem; stored: ImportantDate | null; hasBirthday: boolean };

/** Add, edit or delete an Important date of a Friend (docs/design/screens/17). */
export default function ImportantDateScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const showSnackbar = useSnackbar();
  const { friendId, dateId } = useLocalSearchParams<ImportantDateParams>();
  const [load, setLoad] = useState<Load>('loading');

  const read = useCallback(() => {
    Promise.all([getFriend(db, friendId), listImportantDates(db, friendId)]).then(
      ([friend, dates]) => {
        const stored = dates.find(({ id }) => id === dateId) ?? null;
        const hasBirthday = dates.some(({ kind }) => kind === 'birthday');
        setLoad(friend && (stored || !dateId) ? { friend, stored, hasBirthday } : 'failed');
      },
      () => setLoad('failed'),
    );
  }, [db, dateId, friendId]);
  useEffect(read, [read]);

  /** The date is saved whatever comes of this; the phone asks for permission over the Brief. */
  const setReminder = async (savedId: string) => {
    const outcome = await scheduleDateReminder(db, savedId);
    if (outcome === 'off') showSnackbar(t('snackbar.dateSavedRemindersOff'));
    if (outcome === 'failed') showSnackbar(t('snackbar.dateSavedScheduleFailed'));
  };

  if (typeof load === 'object') {
    return (
      <ImportantDateForm
        {...load}
        onSave={async (details) => {
          if (dateId) await updateImportantDate(db, dateId, details);
          const savedId = dateId ?? (await addImportantDate(db, friendId, details));
          router.back();
          void setReminder(savedId);
        }}
        onDelete={async () => {
          if (dateId) await removeImportantDate(db, dateId);
          router.back();
          // It is gone either way; tried again when the app next opens.
          refreshDateReminders(db).catch(() => {});
        }}
        onClose={router.back}
      />
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.fill,
        { backgroundColor: theme.colors.background, paddingHorizontal: theme.size.screenPadding },
      ]}
    >
      <ModalHeader onClose={router.back} />
      {load === 'loading' ? (
        <SkeletonRows padded={false} />
      ) : (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: read }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
