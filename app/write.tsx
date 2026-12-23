import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { orderFriendsForHome } from '@/domain/lastInTouch';
import { toLocalDate } from '@/domain/localDate';
import { returnKeyAction } from '@/domain/writeAbout';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { captureRoute } from '@/ui/captureRoute';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { FriendResultRow } from '@/ui/FriendResultRow';
import { RowSeparator } from '@/ui/FriendRow';
import { FriendSearchBox } from '@/ui/FriendSearchBox';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { PickedFriends } from '@/ui/PickedFriends';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { SpokeOnChip } from '@/ui/SpokeOnChip';
import { useFriendPicker } from '@/ui/useFriendPicker';

const RECENT_COUNT = 8;

/** "Write about…": find or add Friends, then one Capture screen each (docs/design/screens/02). */
export default function WriteAboutScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const picker = useFriendPicker(db);
  const { friends, query, setQuery, trimmed, picked, pickedFriends, pending } = picker;
  const [spokeOn, setSpokeOn] = useState(() => toLocalDate(new Date()));
  const openedRef = useRef(false);
  const today = toLocalDate(new Date());

  const rows = useMemo(
    () =>
      trimmed === '' && friends !== null
        ? orderFriendsForHome(friends)
            .slice(0, RECENT_COUNT)
            .map((friend) => ({ type: 'friend' as const, friend }))
        : picker.results,
    [friends, picker.results, trimmed],
  );

  const openCapture = (friendIds: readonly string[]) => {
    if (openedRef.current) return;
    openedRef.current = true;
    router.replace(captureRoute(friendIds, spokeOn));
  };

  /** The shortcut for the usual case, one Friend: type the name, Return, write. */
  const onReturn = () => {
    if (picker.isBusy() || picked.length > 0) return;
    const action = returnKeyAction(rows);
    if (action?.type === 'add') void picker.add(action.name, (id) => openCapture([id]));
    else if (action?.type === 'pick') openCapture([action.friend.id]);
  };

  const noFriendsYet =
    !picker.readFailed && friends !== null && friends.length === 0 && trimmed === '';

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader title={t('write.title')} onClose={() => router.back()} />
        <FriendSearchBox
          testID="write-search"
          autoFocus
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={onReturn}
          returnKeyType="go"
          placeholder={t('write.searchPlaceholder')}
        />
        {picker.readFailed ? <ErrorBanner message={t('home.error.title')} /> : null}
        {picker.error ? <ErrorBanner message={picker.error} /> : null}
      </View>
      <PickedFriends friends={pickedFriends} onUnpick={picker.unpick} />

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
            extraData={picked}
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
                onPress={picker.onResult}
                disabled={pending}
                picked={item.type === 'friend' && picked.includes(item.friend.id)}
              />
            )}
          />
        )}
        <View
          style={[
            styles.bar,
            {
              backgroundColor: theme.colors.surfaceMuted,
              paddingHorizontal: theme.size.screenPadding,
              paddingVertical: theme.space.sm,
              gap: theme.space.sm,
            },
          ]}
        >
          <View>
            <SpokeOnChip value={spokeOn} onChange={setSpokeOn} onBar />
          </View>
          <PrimaryButton
            testID="write-go"
            size="compact"
            label={picked.length > 1 ? t('write.goCount', { count: picked.length }) : t('write.go')}
            trailingIcon="arrow-forward"
            onPress={() => openCapture(picked)}
            disabled={pending || picked.length === 0}
          />
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  centred: { textAlign: 'center' },
});
