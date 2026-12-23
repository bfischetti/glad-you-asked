import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listFriends, type FriendListItem } from '@/db/friends';
import { orderFriendsForHome } from '@/domain/lastInTouch';
import { toLocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { friendDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { FriendRow, RowSeparator } from '@/ui/FriendRow';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

type Load =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; friends: FriendListItem[] };

/**
 * Home (docs/design/screens/01): Friends by Last in touch, and "Write about…".
 * Upcoming (#18) and Show archived (#23) come later.
 */
export default function HomeScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions({ largeTitle: true });
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  const refresh = useCallback(() => {
    listFriends(db).then(
      (friends) => setLoad({ status: 'ready', friends }),
      () => setLoad({ status: 'failed' }),
    );
  }, [db]);

  // Reload whenever Home is shown, e.g. after saving a Note in Capture.
  useFocusEffect(refresh);

  const today = toLocalDate(new Date());
  const friends = useMemo(
    () => (load.status === 'ready' ? orderFriendsForHome(load.friends) : []),
    [load],
  );

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      edges={['bottom', 'left', 'right']}
      testID="home-screen"
    >
      <Stack.Screen
        options={{
          ...headerOptions,
          title: t('home.title'),
          headerRight: () => <SettingsButton />,
        }}
      />

      {load.status === 'loading' ? (
        <SkeletonRows />
      ) : load.status === 'failed' ? (
        <ScreenMessage
          title={t('home.error.title')}
          body={t('home.error.body')}
          action={{ label: t('common.tryAgain'), onPress: refresh }}
        />
      ) : friends.length === 0 ? (
        <ScreenMessage title={t('home.empty.title')} body={t('home.empty.body')} />
      ) : (
        <FlatList
          data={friends}
          contentInsetAdjustmentBehavior="automatic"
          keyExtractor={(friend) => friend.id}
          ListHeaderComponent={
            <AppText
              variant="heading"
              accessibilityRole="header"
              style={{
                paddingHorizontal: theme.size.screenPadding,
                paddingTop: theme.space.xl,
                paddingBottom: theme.space.sm,
              }}
            >
              {t('home.friends')}
            </AppText>
          }
          ItemSeparatorComponent={RowSeparator}
          renderItem={({ item }) => (
            <FriendRow
              testID={`friend-row-${item.id}`}
              name={item.name}
              detail={friendDetail(item, today)}
              chevron
              onPress={() =>
                router.push({
                  pathname: '/friend/[id]',
                  params: { id: item.id, name: item.name },
                })
              }
            />
          )}
        />
      )}

      <View
        style={{
          paddingHorizontal: theme.space.lg,
          paddingTop: theme.space.sm,
          paddingBottom: theme.space.sm,
        }}
      >
        <PrimaryButton
          testID="write-about"
          icon="create-outline"
          label={t('home.writeAbout')}
          disabled={load.status === 'failed'}
          onPress={() => router.push('/write')}
        />
      </View>
    </SafeAreaView>
  );
}

function SettingsButton() {
  const router = useRouter();
  const { colors, size } = useTheme();
  return (
    <Pressable
      testID="home-settings"
      accessibilityRole="button"
      accessibilityLabel={t('home.settings')}
      onPress={() => router.push('/settings')}
      android_ripple={{ color: colors.surfacePressed, borderless: true }}
      style={[styles.iconButton, { width: size.minTapTarget, height: size.minTapTarget }]}
    >
      <Ionicons name="settings-outline" size={size.icon} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
});
