import { Ionicons } from '@expo/vector-icons';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { FriendListItem } from '@/db/friends';
import { assembleCombinedBrief, type CombinedBriefSection, type OpenItem } from '@/domain/brief';
import { toLocalDate } from '@/domain/localDate';
import { isUpcoming } from '@/domain/meetup';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatLocalDate } from '@/i18n/format';
import { meetupTitle, openItemDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { CheckboxRow } from '@/ui/brief/CheckboxRow';
import { useCombinedBrief } from '@/ui/brief/useCombinedBrief';
import { withLingering } from '@/ui/brief/useTickableNotes';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { HeaderMenu } from '@/ui/HeaderMenu';
import { useDeleteMeetup } from '@/ui/meetup/useDeleteMeetup';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

/** The Combined brief (docs/design/screens/05): what is open for each Friend at a Meetup. */
export default function CombinedBriefScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions();
  const deleteMeetup = useDeleteMeetup();
  const { data, problem, lingering, refresh, setDone } = useCombinedBrief(id);

  const now = new Date();
  const sections = assembleCombinedBrief({
    attendees: (data?.attendees ?? []).map(({ friend, notes }) => ({
      friend,
      notes: withLingering(notes, lingering),
    })),
    today: toLocalDate(now),
  });

  // One Friend, say after the other was taken out: their Brief says more.
  const [only, ...others] = data?.attendees ?? [];
  if (only && others.length === 0) {
    const { id: friendId, name } = only.friend;
    return <Redirect href={{ pathname: '/friend/[id]', params: { id: friendId, name } }} />;
  }

  const onDelete = async () => {
    if (await deleteMeetup(id)) router.dismissTo('/');
  };
  const title = data ? meetupTitle(data.meetup.startsAt, now, deviceFormatContext()) : '';
  // A past Meetup can't be edited, and is only seen here from an old notification.
  const hasMenu = data !== null && problem !== 'notFound' && isUpcoming(data.meetup.startsAt, now);

  return (
    <View
      testID="combined-brief"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
    >
      <Stack.Screen
        options={{
          ...headerOptions,
          title: '',
          headerBackTitle: t('common.home'),
          headerRight: hasMenu
            ? () => (
                <HeaderMenu
                  testID="meetup-more"
                  title={title}
                  items={[
                    {
                      label: t('home.meetupEdit'),
                      onPress: () => router.push({ pathname: '/meetup/[id]/edit', params: { id } }),
                    },
                    {
                      label: t('home.meetupDelete'),
                      destructive: true,
                      onPress: () => void onDelete(),
                    },
                  ]}
                />
              )
            : undefined,
        }}
      />
      {problem === 'notFound' ? (
        <ScreenMessage
          title={t('combined.meetupDeleted')}
          action={{ label: t('common.goHome'), onPress: () => router.dismissTo('/') }}
        />
      ) : (
        <SafeAreaView style={styles.fill} edges={['bottom', 'left', 'right']}>
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: theme.size.screenPadding,
              paddingBottom: theme.space.xl,
              gap: theme.space.lg,
            }}
          >
            {problem === 'failed' ? (
              <ErrorBanner message={t('home.error.title')} onRetry={() => void refresh()} />
            ) : null}
            {data ? (
              <View style={{ gap: theme.space.xs }}>
                <AppText variant="title" accessibilityRole="header">
                  {title}
                </AppText>
                {data.meetup.place ? <Place place={data.meetup.place} /> : null}
              </View>
            ) : null}
            {data === null && problem === null ? <SkeletonRows padded={false} /> : null}
            {sections.map((section, index) => (
              <FriendSection
                key={section.friend.id}
                section={section}
                separated={index > 0}
                lingering={lingering}
                onOpen={() =>
                  router.push({
                    pathname: '/friend/[id]',
                    params: { id: section.friend.id, name: section.friend.name, from: 'meetup' },
                  })
                }
                onSetDone={(bulletId, done) => void setDone(bulletId, done)}
              />
            ))}
          </ScrollView>
        </SafeAreaView>
      )}
    </View>
  );
}

function Place({ place }: { place: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { gap: theme.space.xs }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons
          name="location-outline"
          size={theme.size.iconSmall}
          color={theme.colors.textSecondary}
        />
      </View>
      <AppText variant="callout" color="textSecondary" style={styles.shrink}>
        {place}
      </AppText>
    </View>
  );
}

interface FriendSectionProps {
  section: CombinedBriefSection<FriendListItem>;
  /** A line above, between Friends. */
  separated: boolean;
  lingering: ReadonlySet<string>;
  onOpen: () => void;
  onSetDone: (bulletId: string, done: boolean) => void;
}

function FriendSection({ section, separated, lingering, onOpen, onSetDone }: FriendSectionProps) {
  const theme = useTheme();
  const formats = deviceFormatContext();
  const { friend, followUps, situations } = section;

  const row = (item: OpenItem, kind: 'followup' | 'situation') => (
    <CheckboxRow
      key={item.bulletId}
      testID={`open-item-${item.bulletId}`}
      showKind
      text={item.text}
      kind={kind}
      checked={lingering.has(item.bulletId)}
      sensitive={item.sensitive}
      faded={item.faded ? { date: formatLocalDate(item.spokeOn, formats) } : null}
      // Other dates are left out to keep it short.
      detail={item.faded ? openItemDetail(item, formats) : null}
      onToggle={() => onSetDone(item.bulletId, !lingering.has(item.bulletId))}
    />
  );

  return (
    <View
      testID={`combined-section-${friend.id}`}
      style={
        separated && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
          paddingTop: theme.space.sm,
        }
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(
          friend.archived ? 'combined.openArchivedBriefA11y' : 'combined.openBriefA11y',
          { name: friend.name },
        )}
        onPress={onOpen}
        android_ripple={{ color: theme.colors.surfacePressed }}
        style={({ pressed }) => [
          styles.header,
          {
            minHeight: theme.size.minTapTarget,
            gap: theme.space.md,
            paddingVertical: theme.space.sm,
          },
          Platform.OS === 'ios' && pressed
            ? { backgroundColor: theme.colors.surfacePressed }
            : null,
        ]}
      >
        <AppText variant="heading" style={styles.fill}>
          {friend.name}
          {friend.archived ? (
            <AppText variant="callout" color="textSecondary">
              {' '}
              {t('combined.archived')}
            </AppText>
          ) : null}
        </AppText>
        <View style={[styles.row, { gap: theme.space.xs }]}>
          <AppText variant="label" color="accentText">
            {t('combined.openBrief')}
          </AppText>
          <Ionicons
            name="chevron-forward"
            size={theme.size.iconSmall}
            color={theme.colors.accentText}
          />
        </View>
      </Pressable>
      {followUps.length + situations.length === 0 ? (
        <AppText color="textSecondary">{t('brief.followupsEmpty')}</AppText>
      ) : null}
      {followUps.map((item) => row(item, 'followup'))}
      {situations.map((item) => row(item, 'situation'))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  shrink: { flexShrink: 1 },
});
