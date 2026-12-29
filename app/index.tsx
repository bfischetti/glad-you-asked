import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listDrafts, type DraftListItem } from '@/db/drafts';
import { listFriends, type FriendListItem } from '@/db/friends';
import { listActiveImportantDates, type FriendsImportantDate } from '@/db/importantDates';
import { listUpcomingMeetups, type Meetup } from '@/db/meetups';
import { upcomingOnHome } from '@/domain/importantDate';
import { orderFriendsForHome } from '@/domain/lastInTouch';
import { toLocalDate } from '@/domain/localDate';
import { finishFirstLaunch, useIsFirstLaunch } from '@/firstLaunch';
import { t } from '@/i18n';
import { friendDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { briefDatesRoute } from '@/ui/briefRoute';
import { continueDraftRoute } from '@/ui/captureRoute';
import { DraftsSection } from '@/ui/DraftsSection';
import { everyMinute } from '@/ui/everyMinute';
import { FriendRow, RowSeparator } from '@/ui/FriendRow';
import { UpcomingSection } from '@/ui/meetup/UpcomingSection';
import { useDeleteMeetup } from '@/ui/meetup/useDeleteMeetup';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { TextButton } from '@/ui/TextButton';
import { onArchivedChanged } from '@/ui/useArchiveFriend';
import { useHeaderOptions } from '@/ui/useHeaderOptions';
import { Welcome } from '@/ui/Welcome';

type Load =
  | { status: 'loading' }
  | { status: 'failed' }
  | {
      status: 'ready';
      friends: FriendListItem[];
      meetups: Meetup[];
      dates: FriendsImportantDate[];
      drafts: DraftListItem[];
      now: Date;
    };

/** Home, or the welcome screen in its place until the owner gets started. */
export default function IndexScreen() {
  const db = useSQLiteContext();
  if (!useIsFirstLaunch()) return <HomeScreen />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Welcome
        // If it can't be stored, this screen comes back next time while the notebook is empty.
        onStart={() => void finishFirstLaunch(db).catch(() => {})}
      />
    </>
  );
}

/**
 * Home (docs/design/screens/01): Drafts to continue, upcoming Meetups and Important dates, Friends by Last in
 * touch, and "Write about…".
 */
function HomeScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions({ largeTitle: true });
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  const refresh = useCallback(() => {
    const now = new Date();
    Promise.all([
      listFriends(db),
      listUpcomingMeetups(db),
      listActiveImportantDates(db),
      listDrafts(db),
    ]).then(
      ([friends, meetups, dates, drafts]) =>
        setLoad({ status: 'ready', friends, meetups, dates, drafts, now }),
      () => setLoad({ status: 'failed' }),
    );
  }, [db]);

  // Reload whenever Home is shown, e.g. after saving a Note in Capture, and then as time
  // passes: a Meetup starts, or midnight turns "in touch today" into "yesterday".
  useFocusEffect(
    useCallback(() => {
      refresh();
      const stops = [everyMinute(refresh), onArchivedChanged(refresh)];
      return () => stops.forEach((stop) => stop());
    }, [refresh]),
  );

  const friends = useMemo(
    () => (load.status === 'ready' ? orderFriendsForHome(load.friends) : []),
    [load],
  );

  const upcoming = useMemo(
    () => (load.status === 'ready' ? upcomingOnHome(load.meetups, load.dates, load.now) : []),
    [load],
  );

  const archivedCount =
    load.status === 'ready' ? load.friends.filter(({ archived }) => archived).length : 0;
  const showArchived =
    archivedCount > 0 ? (
      <TextButton
        testID="show-archived"
        quiet
        label={t('home.showArchived', { count: archivedCount })}
        onPress={() => router.push('/archived')}
      />
    ) : null;

  const deleteMeetup = useDeleteMeetup();

  const planMeetup = () => router.push('/meetup/new');
  const editMeetup = ({ id }: Meetup) =>
    router.push({ pathname: '/meetup/[id]/edit', params: { id } });
  const openFriend = ({ id, name }: { id: string; name: string }) =>
    router.push({ pathname: '/friend/[id]', params: { id, name } });
  /** One Friend: their Brief. Several: the Combined brief. */
  const openMeetup = (meetup: Meetup) => {
    const [first, ...others] = meetup.friends;
    if (first && others.length === 0) openFriend(first);
    else router.push({ pathname: '/meetup/[id]/brief', params: { id: meetup.id } });
  };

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
      ) : friends.length === 0 && upcoming.length === 0 && load.drafts.length === 0 ? (
        <>
          <ScreenMessage
            title={t('home.empty.title')}
            body={t('home.empty.body')}
            action={{ label: t('home.empty.planInstead'), onPress: planMeetup }}
          />
          {showArchived}
        </>
      ) : (
        <FlatList
          data={friends}
          contentInsetAdjustmentBehavior="automatic"
          keyExtractor={(friend) => friend.id}
          ListHeaderComponent={
            <>
              {load.drafts.length > 0 ? (
                <DraftsSection
                  drafts={load.drafts}
                  now={load.now}
                  onOpen={({ id }) => router.push(continueDraftRoute(id))}
                />
              ) : null}
              {upcoming.length > 0 ? (
                <UpcomingSection
                  items={upcoming}
                  now={load.now}
                  onPlan={planMeetup}
                  onOpen={openMeetup}
                  onOpenDate={({ friend }) => router.push(briefDatesRoute(friend))}
                  onEdit={editMeetup}
                  onDelete={(meetup) =>
                    void deleteMeetup(meetup.id).then((deleted) => deleted && refresh())
                  }
                />
              ) : null}
              {friends.length > 0 ? (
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
              ) : null}
            </>
          }
          ListFooterComponent={
            <>
              {showArchived}
              {upcoming.length === 0 ? (
                <TextButton
                  testID="plan-meetup"
                  icon="calendar-outline"
                  label={t('home.planMeetup')}
                  onPress={planMeetup}
                />
              ) : null}
            </>
          }
          ItemSeparatorComponent={RowSeparator}
          renderItem={({ item }) => (
            <FriendRow
              testID={`friend-row-${item.id}`}
              name={item.name}
              detail={friendDetail(item, toLocalDate(load.now))}
              chevron
              onPress={() => openFriend(item)}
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
