import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { FlatList, StyleSheet, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { orderFriendsForHome } from '@/domain/lastInTouch';
import { toLocalDate } from '@/domain/localDate';
import { returnKeyAction } from '@/domain/writeAbout';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { writeAboutRoute } from '@/ui/captureRoute';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { FriendResultRow } from '@/ui/FriendResultRow';
import { RowSeparator } from '@/ui/FriendRow';
import { FriendSearchBox } from '@/ui/FriendSearchBox';
import { haptic } from '@/ui/haptics';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { useFriendSearch } from '@/ui/useFriendSearch';

const RECENT_COUNT = 8;

/** "Write about…": find or add a Friend, then write about them (docs/design/screens/02). */
export default function WriteAboutScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useTheme();
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  /** Capture is open, or opening. */
  const opened = useRef(false);

  const openCapture = (friendId: string) => {
    if (opened.current) return;
    opened.current = true;
    haptic('selection');
    // On top of this screen, which is still as it was if the owner comes back without writing.
    router.push(writeAboutRoute(friendId));
  };
  const search = useFriendSearch(db, openCapture);
  const { friends, query, setQuery, trimmed, results } = search;
  const today = toLocalDate(new Date());

  const comingBack = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!opened.current) return;
      opened.current = false;
      comingBack.current = true;
      box.current?.focus();
    }, []),
  );
  // Android opens no keyboard for a screen that isn't back in the window yet.
  useEffect(
    () =>
      // Expo Router's type leaves out the native stack's own events.
      (navigation as unknown as NativeStackEvents).addListener('transitionEnd', (event) => {
        if (event.data?.closing || !comingBack.current) return;
        comingBack.current = false;
        box.current?.focus();
      }),
    [navigation],
  );

  const rows = useMemo(
    () =>
      trimmed === '' && friends !== null
        ? orderFriendsForHome(friends)
            .slice(0, RECENT_COUNT)
            .map((friend) => ({ type: 'friend' as const, friend }))
        : results,
    [friends, results, trimmed],
  );

  /** The shortcut for the usual case: type the name, Return, write. */
  const onReturn = () => {
    if (search.isBusy() || opened.current) return;
    const action = returnKeyAction(results);
    if (action?.type === 'add') void search.add(action.name);
    else if (action?.type === 'pick') openCapture(action.friend.id);
  };

  const noFriendsYet = !search.readFailed && friends?.length === 0 && trimmed === '';

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader title={t('write.title')} onClose={() => router.back()} />
        <FriendSearchBox
          ref={box}
          testID="write-search"
          autoFocus
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={onReturn}
          returnKeyType="go"
          placeholder={t('write.searchPlaceholder')}
        />
        {search.readFailed ? <ErrorBanner message={t('home.error.title')} /> : null}
        {search.error ? <ErrorBanner message={search.error} /> : null}
      </View>

      <KeyboardFrame>
        {noFriendsYet ? (
          <View style={[styles.empty, { padding: theme.space.xl }]}>
            <AppText variant="callout" color="textSecondary" style={styles.centred}>
              {t('write.noFriends')}
            </AppText>
          </View>
        ) : (
          <FlatList
            data={rows}
            style={styles.screen}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(row) => (row.type === 'add' ? 'add' : `${row.type}:${row.friend.id}`)}
            ListHeaderComponent={
              trimmed === '' && rows.length > 0 ? (
                <AppText
                  variant="overline"
                  color="textSecondary"
                  style={{
                    paddingHorizontal: theme.size.screenPadding,
                    paddingTop: theme.space.lg,
                    paddingBottom: theme.space.xs,
                  }}
                >
                  {t('write.recent')}
                </AppText>
              ) : undefined
            }
            ItemSeparatorComponent={RowSeparator}
            renderItem={({ item }) => (
              <FriendResultRow
                row={item}
                today={today}
                onPress={(row) => {
                  if (!opened.current) search.onResult(row);
                }}
                disabled={search.pending}
              />
            )}
          />
        )}
      </KeyboardFrame>
    </SafeAreaView>
  );
}

interface NativeStackEvents {
  addListener: (
    type: 'transitionEnd',
    listener: (event: { readonly data?: { readonly closing: boolean } }) => void,
  ) => () => void;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  centred: { textAlign: 'center' },
});
