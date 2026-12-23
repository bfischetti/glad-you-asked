import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listFriends, type FriendListItem } from '@/db/friends';
import { orderArchivedFriends } from '@/domain/lastInTouch';
import { toLocalDate, type LocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { friendDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { FriendRow, RowSeparator } from '@/ui/FriendRow';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { TextButton } from '@/ui/TextButton';
import { onArchivedChanged, useArchiveFriend } from '@/ui/useArchiveFriend';
import { useHeaderOptions } from '@/ui/useHeaderOptions';
import { useLargeText } from '@/ui/useLargeText';

type Load = 'loading' | 'failed' | { friends: FriendListItem[]; today: LocalDate };

/** Archived friends, to open or bring back (docs/design/screens/09). */
export default function ArchivedFriendsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions({ largeTitle: true });
  const { unarchive } = useArchiveFriend();
  const [load, setLoad] = useState<Load>('loading');

  const refresh = useCallback(() => {
    listFriends(db).then(
      (friends) =>
        setLoad({ friends: orderArchivedFriends(friends), today: toLocalDate(new Date()) }),
      () => setLoad('failed'),
    );
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      return onArchivedChanged(refresh);
    }, [refresh]),
  );

  return (
    <SafeAreaView
      testID="archived-screen"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <Stack.Screen
        options={{
          ...headerOptions,
          title: t('archived.title'),
          headerBackTitle: t('common.home'),
        }}
      />
      {load === 'loading' ? (
        <SkeletonRows />
      ) : load === 'failed' ? (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: refresh }}
        />
      ) : load.friends.length === 0 ? (
        <ScreenMessage title={t('archived.empty')} />
      ) : (
        <FlatList
          data={load.friends}
          contentInsetAdjustmentBehavior="automatic"
          keyExtractor={(friend) => friend.id}
          ItemSeparatorComponent={RowSeparator}
          renderItem={({ item }) => (
            <ArchivedRow
              friend={item}
              today={load.today}
              onOpen={() =>
                router.push({
                  pathname: '/friend/[id]',
                  params: { id: item.id, name: item.name, from: 'archived' },
                })
              }
              onUnarchive={() => void unarchive(item)}
            />
          )}
          ListFooterComponent={
            <AppText
              variant="footnote"
              color="textSecondary"
              style={{ padding: theme.size.screenPadding }}
            >
              {t('archived.footer')}
            </AppText>
          }
        />
      )}
    </SafeAreaView>
  );
}

function ArchivedRow({
  friend,
  today,
  onOpen,
  onUnarchive,
}: {
  friend: FriendListItem;
  today: LocalDate;
  onOpen: () => void;
  onUnarchive: () => void;
}) {
  const theme = useTheme();
  const largeText = useLargeText();
  return (
    <View style={largeText ? styles.stacked : styles.row}>
      <View style={largeText ? styles.wide : styles.fill}>
        <FriendRow
          testID={`archived-row-${friend.id}`}
          name={friend.name}
          detail={friendDetail(friend, today)}
          onPress={onOpen}
        />
      </View>
      <View style={{ paddingHorizontal: theme.size.screenPadding }}>
        <TextButton
          label={t('archived.unarchive')}
          accessibilityLabel={t('archived.unarchiveA11y', { name: friend.name })}
          onPress={onUnarchive}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wide: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center' },
  stacked: { alignItems: 'flex-start' },
});
