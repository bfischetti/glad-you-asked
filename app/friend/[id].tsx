import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  assembleBrief,
  briefNotesPage,
  type BriefNote,
  type OpenItem,
  type ShownNote,
} from '@/domain/brief';
import { toLocalDate, type LocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatLocalDate } from '@/i18n/format';
import { friendDetail, openItemDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { CheckboxRow } from '@/ui/brief/CheckboxRow';
import { NoteCard } from '@/ui/brief/NoteCard';
import { useBrief } from '@/ui/brief/useBrief';
import { captureRoute } from '@/ui/captureRoute';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { Snackbar } from '@/ui/Snackbar';
import { haptic } from '@/ui/haptics';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

/** How long a source Note stays highlighted after a long-press on its open item. */
const HIGHLIGHT_MS = 2000;

interface Message {
  /** New for every message, so showing the same text again restarts its timer. */
  id: number;
  text: string;
  undo?: () => void;
}

/**
 * The Brief (docs/design/screens/04): open Follow-ups, open Situations, recent Notes.
 * Relations (#21) go between Situations and Notes; the ⋯ menus and the Tag filter
 * come with #19, #20 and archive/delete.
 */
export default function BriefScreen() {
  const { id, name: passedName } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions();
  const { data, problem, lingering, refresh, setDone, unarchive } = useBrief(id);
  const [message, setMessage] = useState<Message | null>(null);

  const today = toLocalDate(new Date());
  const name = data?.friend.name ?? passedName ?? '';

  const say = (text: string, undo?: () => void) =>
    setMessage((last) => ({ id: (last?.id ?? 0) + 1, text, undo }));

  const onSetDone = async (bulletId: string, done: boolean) => {
    const bullet = data?.notes.flatMap(({ bullets }) => bullets).find((b) => b.id === bulletId);
    if (!bullet) return;
    haptic('selection');
    if (done) {
      say(
        t(bullet.kind === 'situation' ? 'snackbar.situationOver' : 'snackbar.followupDone'),
        () => void onSetDone(bulletId, false),
      );
    } else {
      // "Follow-up done · Undo" no longer applies.
      setMessage(null);
    }
    if (!(await setDone(bulletId, done))) say(t('snackbar.updateFailed'));
  };

  const onUnarchive = async () => {
    if (!(await unarchive())) say(t('snackbar.updateFailed'));
  };

  const header = (
    <Stack.Screen options={{ ...headerOptions, title: '', headerBackTitle: t('common.home') }} />
  );

  if (problem === 'notFound') {
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
        {header}
        <ScreenMessage
          title={t('brief.notFound')}
          action={{ label: t('common.goHome'), onPress: () => router.dismissTo('/') }}
        />
      </View>
    );
  }

  return (
    <View testID="brief-screen" style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      {header}
      <SafeAreaView style={styles.fill} edges={['bottom', 'left', 'right']}>
        <BriefBody
          title={
            <View style={{ gap: theme.space.xs }}>
              <AppText variant="title" accessibilityRole="header">
                {name}
              </AppText>
              {data ? (
                <AppText variant="callout" color="textSecondary">
                  {friendDetail(data.friend, today)}
                </AppText>
              ) : null}
              {data?.friend.archived ? (
                <ArchivedBanner name={name} onUnarchive={() => void onUnarchive()} />
              ) : null}
              {problem === 'failed' ? (
                <ErrorBanner
                  message={name ? t('brief.error.load', { name }) : t('home.error.title')}
                  onRetry={() => void refresh()}
                />
              ) : null}
            </View>
          }
          loading={problem === null}
          friendName={name}
          notes={data?.notes ?? null}
          lingering={lingering}
          today={today}
          onSetDone={(bulletId, done) => void onSetDone(bulletId, done)}
        />
        <View style={{ paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm }}>
          <PrimaryButton
            testID="add-note"
            icon="create-outline"
            label={t('brief.addNote')}
            disabled={data === null}
            onPress={() => router.push(captureRoute([id], toLocalDate(new Date())))}
          />
        </View>
      </SafeAreaView>
      {message ? (
        <Snackbar
          key={message.id}
          aboveDock
          message={message.text}
          onHide={() => setMessage((now) => (now?.id === message.id ? null : now))}
          action={message.undo && { label: t('common.undo'), onPress: message.undo }}
        />
      ) : null}
    </View>
  );
}

interface BriefBodyProps {
  title: ReactNode;
  loading: boolean;
  friendName: string;
  notes: BriefNote[] | null;
  lingering: ReadonlySet<string>;
  today: LocalDate;
  onSetDone: (bulletId: string, done: boolean) => void;
}

function BriefBody({
  title,
  loading,
  friendName,
  notes,
  lingering,
  today,
  onSetDone,
}: BriefBodyProps) {
  const theme = useTheme();
  const formats = deviceFormatContext();
  const [pages, setPages] = useState(1);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const notesTop = useRef(0);
  const noteTops = useRef(new Map<string, number>());
  /** A Note to scroll to as soon as it has been laid out. */
  const scrollTarget = useRef<string | null>(null);

  useEffect(() => {
    if (highlighted === null) return;
    const timer = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  const open = useMemo(
    () =>
      assembleBrief({
        notes: (notes ?? []).map((note) => ({
          ...note,
          // Just ticked: keeps its place on the open list for a moment.
          bullets: note.bullets.map((bullet) =>
            lingering.has(bullet.id) && bullet.kind !== null
              ? { ...bullet, state: 'open', doneAt: null }
              : bullet,
          ),
        })),
        relations: [],
        today,
      }),
    [notes, lingering, today],
  );

  const { shown, hasMore } = useMemo(() => notesUpTo(notes ?? [], pages), [notes, pages]);

  const scrollToNote = (noteId: string) => {
    const top = noteTops.current.get(noteId);
    if (top === undefined) return;
    scrollTarget.current = null;
    scroll.current?.scrollTo({ y: notesTop.current + top, animated: true });
  };

  const showSource = (noteId: string) => {
    let needed = pages;
    while (!notesUpTo(notes ?? [], needed).shown.some(({ id }) => id === noteId)) {
      if (!notesUpTo(notes ?? [], needed).hasMore) return;
      needed += 1;
    }
    setPages(needed);
    setHighlighted(noteId);
    scrollTarget.current = noteId;
    scrollToNote(noteId);
  };

  const openRow = (item: OpenItem, kind: 'followup' | 'situation') => (
    <CheckboxRow
      key={item.bulletId}
      testID={`open-item-${item.bulletId}`}
      text={item.text}
      kind={kind}
      checked={lingering.has(item.bulletId)}
      sensitive={item.sensitive}
      faded={item.faded ? { date: formatLocalDate(item.spokeOn, formats) } : null}
      detail={openItemDetail(item, formats)}
      onToggle={() => onSetDone(item.bulletId, !lingering.has(item.bulletId))}
      onLongPress={() => showSource(item.noteId)}
    />
  );

  return (
    <ScrollView
      ref={scroll}
      style={styles.fill}
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: theme.size.screenPadding,
        paddingBottom: theme.space.xl,
        gap: theme.space.xl,
      }}
    >
      {title}
      {notes === null ? (
        loading ? (
          <SkeletonRows padded={false} />
        ) : null
      ) : (
        <>
          <OpenSection
            testID="brief-followups"
            icon="chatbubble-ellipses-outline"
            title={t('brief.followups')}
            items={open.followUps}
            lingering={lingering}
            empty={t('brief.followupsEmpty')}
            renderItem={(item) => openRow(item, 'followup')}
          />
          <OpenSection
            testID="brief-situations"
            icon="leaf-outline"
            title={t('brief.situations')}
            items={open.situations}
            lingering={lingering}
            empty={t('brief.situationsEmpty')}
            renderItem={(item) => openRow(item, 'situation')}
          />
          <View
            testID="brief-notes"
            style={{ gap: theme.space.md }}
            onLayout={(e) => {
              notesTop.current = e.nativeEvent.layout.y;
            }}
          >
            <SectionHeading icon="document-text-outline" title={t('brief.notes')} />
            {shown.length === 0 ? (
              <AppText color="textSecondary">{t('brief.notesEmpty', { name: friendName })}</AppText>
            ) : null}
            {shown.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                formats={formats}
                highlighted={highlighted === note.id}
                onSetDone={onSetDone}
                onLayout={(e) => {
                  noteTops.current.set(note.id, e.nativeEvent.layout.y);
                  if (scrollTarget.current === note.id) scrollToNote(note.id);
                }}
              />
            ))}
            {hasMore ? (
              <TextButton
                testID="show-more-notes"
                label={t('brief.showMore')}
                onPress={() => setPages(pages + 1)}
              />
            ) : null}
          </View>
        </>
      )}
    </ScrollView>
  );
}

/** The first `pages` pages of Notes together. */
function notesUpTo(notes: BriefNote[], pages: number): { shown: ShownNote[]; hasMore: boolean } {
  const all = Array.from({ length: pages }, (_, page) => briefNotesPage(notes, { page }));
  return { shown: all.flatMap((page) => page.notes), hasMore: all.at(-1)?.hasMore ?? false };
}

interface OpenSectionProps {
  testID: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  items: OpenItem[];
  lingering: ReadonlySet<string>;
  empty: string;
  renderItem: (item: OpenItem) => ReactNode;
}

function OpenSection({
  testID,
  icon,
  title,
  items,
  lingering,
  empty,
  renderItem,
}: OpenSectionProps) {
  const count = items.filter(({ bulletId }) => !lingering.has(bulletId)).length;
  return (
    <View testID={testID}>
      <SectionHeading icon={icon} title={title} count={count} />
      {items.length === 0 ? <AppText color="textSecondary">{empty}</AppText> : null}
      {items.map(renderItem)}
    </View>
  );
}

function SectionHeading({
  icon,
  title,
  count = 0,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  count?: number;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.heading, { gap: theme.space.sm, paddingBottom: theme.space.xs }]}>
      {/* Hidden: a screen reader would try to read the icon font's glyph. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name={icon} size={theme.size.icon} color={theme.colors.textSecondary} />
      </View>
      <AppText variant="heading" accessibilityRole="header" style={styles.fill}>
        {title}
      </AppText>
      {count > 0 ? (
        <AppText variant="footnote" color="textSecondary">
          {count}
        </AppText>
      ) : null}
    </View>
  );
}

function ArchivedBanner({ name, onUnarchive }: { name: string; onUnarchive: () => void }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.heading,
        {
          gap: theme.space.md,
          paddingHorizontal: theme.space.md,
          borderRadius: theme.radius.md,
          backgroundColor: theme.colors.surfaceMuted,
        },
      ]}
    >
      <AppText variant="callout" style={[styles.fill, { paddingVertical: theme.space.md }]}>
        {t('brief.archivedBanner', { name })}
      </AppText>
      <TextButton label={t('brief.menu.unarchive')} onPress={onUnarchive} />
    </View>
  );
}

function TextButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.button, { minHeight: theme.size.minTapTarget }]}
    >
      <AppText variant="bodyStrong" color="accentText">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center' },
  button: { alignItems: 'center', justifyContent: 'center' },
});
