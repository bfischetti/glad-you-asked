import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listFriends, type FriendListItem } from '@/db/friends';
import { orderFriendsForHome } from '@/domain/lastInTouch';
import { toLocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { friendDetail } from '@/i18n/labels';
import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { FriendRow, RowSeparator } from '@/ui/FriendRow';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

type Load =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; friends: FriendListItem[] };

/**
 * Home (docs/design/screens/01): Friends by Last in touch, and "Write about…".
 * Upcoming (#18) and Show archived (#23) come later;
 * rows open the Brief once it exists (#17).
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
        <Skeleton />
      ) : load.status === 'failed' ? (
        <Message
          title={t('home.error.title')}
          body={t('home.error.body')}
          action={{ label: t('common.tryAgain'), onPress: refresh }}
        />
      ) : friends.length === 0 ? (
        <Message title={t('home.empty.title')} body={t('home.empty.body')} />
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

/** Empty and error states: text only, centred (DESIGN §9 Empty state). */
function Message({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  const theme = useTheme();
  return (
    <View style={[styles.message, { padding: theme.space.xl, gap: theme.space.md }]}>
      <AppText variant="heading" style={styles.centred}>
        {title}
      </AppText>
      <AppText variant="callout" color="textSecondary" style={styles.centred}>
        {body}
      </AppText>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={{ minHeight: theme.size.minTapTarget, justifyContent: 'center' }}
        >
          <AppText variant="bodyStrong" color="accentText">
            {action.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Nothing for the first 300 ms, then three placeholder Friend rows. */
function Skeleton() {
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), motion.loadingDelayMs);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return <View style={styles.screen} />;
  const block = (width: `${number}%`, height: number) => (
    <View
      style={{
        width,
        height,
        borderRadius: theme.radius.sm,
        backgroundColor: theme.colors.surfaceMuted,
      }}
    />
  );
  return (
    <View
      style={[styles.screen, { paddingTop: theme.space.xl }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            minHeight: theme.size.rowMinHeight,
            paddingHorizontal: theme.size.screenPadding,
            justifyContent: 'center',
            gap: theme.space.xs,
          }}
        >
          {block('60%', 16)}
          {block('35%', 12)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centred: { textAlign: 'center' },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
});
