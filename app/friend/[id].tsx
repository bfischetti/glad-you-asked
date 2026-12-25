import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  assembleBrief,
  briefNotesPage,
  type BriefNote,
  type OpenItem,
  type ShownNote,
} from '@/domain/brief';
import type { ImportantDate } from '@/db/importantDates';
import type { Relation } from '@/db/relations';
import { orderDates } from '@/domain/importantDate';
import { toLocalDate, type LocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatLocalDate } from '@/i18n/format';
import { friendDetail, importantDateLabel, openItemDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { CheckboxRow } from '@/ui/brief/CheckboxRow';
import { ImportantDateRow } from '@/ui/brief/ImportantDateRow';
import { RelationRow } from '@/ui/brief/RelationRow';
import { NoteCard } from '@/ui/brief/NoteCard';
import { TagFilter } from '@/ui/brief/TagFilter';
import { useBrief } from '@/ui/brief/useBrief';
import { withLingering } from '@/ui/brief/useTickableNotes';
import { captureRoute, editNoteRoute } from '@/ui/captureRoute';
import { importantDateRoute } from '@/ui/dates/dateRoute';
import type { MenuItem } from '@/ui/dialogs';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { HeaderMenu } from '@/ui/HeaderMenu';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { TextButton } from '@/ui/TextButton';
import { useArchiveFriend } from '@/ui/useArchiveFriend';
import { useDeleteFriend } from '@/ui/useDeleteFriend';
import { useDeleteNote } from '@/ui/useDeleteNote';
import { relationRoute } from '@/ui/relationRoute';
import { useHeaderOptions } from '@/ui/useHeaderOptions';
import { useLargeText } from '@/ui/useLargeText';

/** The screen that opened it, when that isn't Home. */
type BriefOrigin = 'archived' | 'meetup';

/** Without one, iOS says "Back". */
const BACK_TITLES: Record<BriefOrigin | 'home', () => string | undefined> = {
  home: () => t('common.home'),
  archived: () => t('archived.title'),
  meetup: () => undefined,
};

/** How long a source Note stays highlighted after a long-press on its open item. */
const HIGHLIGHT_MS = 2000;

/**
 * The Brief (docs/design/screens/04): open Follow-ups, Important dates, Relations, recent
 * Notes.
 */
export default function BriefScreen() {
  const {
    id,
    name: passedName,
    from,
    scrollToDates,
  } = useLocalSearchParams<{
    id: string;
    name?: string;
    from?: BriefOrigin;
    /** See `briefDatesRoute`. */
    scrollToDates?: string;
  }>();
  const router = useRouter();
  const theme = useTheme();
  const headerOptions = useHeaderOptions();
  const { data, problem, lingering, refresh, setDone } = useBrief(id);
  const { archive, unarchive } = useArchiveFriend();
  const deleteFriend = useDeleteFriend();
  const deleteNote = useDeleteNote();

  const today = toLocalDate(new Date());
  const name = data?.friend.name ?? passedName ?? '';

  const onArchive = async () => {
    if (await archive({ id, name })) router.dismissTo('/');
  };
  const onDelete = async () => {
    if (await deleteFriend({ id, name })) router.dismissTo('/');
  };
  const onUnarchive = () => void unarchive({ id, name });

  const onDeleteNote = async (noteId: string) => {
    if (await deleteNote(noteId)) void refresh();
  };

  const menuItems: MenuItem[] = [
    {
      label: t('brief.menu.rename'),
      onPress: () => router.push({ pathname: '/friend/[id]/rename', params: { id } }),
    },
    data?.friend.archived
      ? { label: t('brief.menu.unarchive'), onPress: onUnarchive }
      : { label: t('brief.menu.archive'), onPress: () => void onArchive() },
    { label: t('brief.menu.delete'), destructive: true, onPress: () => void onDelete() },
  ];

  const header = (
    <Stack.Screen
      options={{
        ...headerOptions,
        title: '',
        headerBackTitle: BACK_TITLES[from ?? 'home'](),
        headerRight:
          data && problem !== 'notFound'
            ? () => <HeaderMenu testID="brief-more" title={name} items={menuItems} />
            : undefined,
      }}
    />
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
                <ArchivedBanner name={name} onUnarchive={onUnarchive} />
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
          importantDates={data?.importantDates ?? []}
          scrollToDates={scrollToDates}
          onAddDate={() => router.push(importantDateRoute(id))}
          onEditDate={(dateId) => router.push(importantDateRoute(id, dateId))}
          relations={data?.relations ?? []}
          onAddRelation={() => router.push(relationRoute(id))}
          onEditRelation={(relationId) => router.push(relationRoute(id, relationId))}
          lingering={lingering}
          today={today}
          onSetDone={(bulletId, done) => void setDone(bulletId, done)}
          onEditNote={(noteId) => router.push(editNoteRoute(noteId))}
          onDeleteNote={(noteId) => void onDeleteNote(noteId)}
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
    </View>
  );
}

interface BriefBodyProps {
  title: ReactNode;
  loading: boolean;
  friendName: string;
  notes: BriefNote[] | null;
  importantDates: readonly ImportantDate[];
  /** Each new value scrolls to the Important dates once. */
  scrollToDates: string | undefined;
  onAddDate: () => void;
  onEditDate: (dateId: string) => void;
  relations: readonly Relation[];
  onAddRelation: () => void;
  onEditRelation: (relationId: string) => void;
  lingering: ReadonlySet<string>;
  today: LocalDate;
  onSetDone: (bulletId: string, done: boolean) => void;
  onEditNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
}

function BriefBody({
  title,
  loading,
  friendName,
  notes,
  importantDates,
  scrollToDates,
  onAddDate,
  onEditDate,
  relations,
  onAddRelation,
  onEditRelation,
  lingering,
  today,
  onSetDone,
  onEditNote,
  onDeleteNote,
}: BriefBodyProps) {
  const theme = useTheme();
  const formats = deviceFormatContext();
  const [pages, setPages] = useState(1);
  /** Shows only the Notes with this Tag; the open lists stay complete. */
  const [tag, setTag] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const notesTop = useRef(0);
  const noteTops = useRef(new Map<string, number>());
  /** A Note to scroll to as soon as it has been laid out. */
  const scrollTarget = useRef<string | null>(null);
  /** Where the Important dates are; null until both they and all of the content are laid out. */
  const datesTop = useRef<number | null>(null);
  const hasSize = useRef(false);
  const scrolledToDates = useRef<string | undefined>(undefined);

  const revealDates = useCallback(() => {
    if (scrollToDates === scrolledToDates.current) return;
    if (datesTop.current === null || !hasSize.current) return;
    scrolledToDates.current = scrollToDates;
    scroll.current?.scrollTo({ y: datesTop.current, animated: true });
  }, [scrollToDates]);
  useEffect(revealDates, [revealDates]);

  useEffect(() => {
    if (highlighted === null) return;
    const timer = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  const open = useMemo(
    () =>
      assembleBrief({
        notes: withLingering(notes ?? [], lingering),
        relations: [],
        today,
      }),
    [notes, lingering, today],
  );

  const dates = useMemo(
    () => orderDates(importantDates, today, importantDateLabel),
    [importantDates, today],
  );

  const { shown, hasMore } = useMemo(() => notesUpTo(notes ?? [], pages, tag), [notes, pages, tag]);

  const filterBy = (next: string | null) => {
    // Already showing: keep the Notes loaded so far.
    if (next === tag) return;
    setTag(next);
    setPages(1);
  };

  const scrollToNote = (noteId: string) => {
    const top = noteTops.current.get(noteId);
    if (top === undefined) return;
    scrollTarget.current = null;
    scroll.current?.scrollTo({ y: notesTop.current + top, animated: true });
  };

  const showSource = (noteId: string) => {
    if (!shown.some(({ id }) => id === noteId)) {
      // The filter hides it, or it is further down.
      const source = pagesUntil(notes ?? [], noteId, tag) ?? pagesUntil(notes ?? [], noteId, null);
      if (!source) return;
      setTag(source.tag);
      setPages(source.pages);
      // It may have been laid out elsewhere before; wait for where it goes now.
      noteTops.current.delete(noteId);
    }
    setHighlighted(noteId);
    scrollTarget.current = noteId;
    scrollToNote(noteId);
  };

  const openRow = (item: OpenItem) => (
    <CheckboxRow
      key={item.bulletId}
      testID={`open-item-${item.bulletId}`}
      text={item.text}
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
      testID="brief-scroll"
      style={styles.fill}
      onContentSizeChange={() => {
        hasSize.current = true;
        revealDates();
      }}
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
            renderItem={openRow}
          />
          <View
            testID="brief-dates"
            onLayout={(e) => {
              datesTop.current = e.nativeEvent.layout.y;
              revealDates();
            }}
          >
            <SectionHeading
              testID="heading-dates"
              icon="calendar-number-outline"
              title={t('dates.title')}
              action={
                <TextButton
                  testID="brief-add-date"
                  label={t('dates.add')}
                  accessibilityLabel={t('dates.addA11y')}
                  onPress={onAddDate}
                />
              }
            />
            {dates.length === 0 ? (
              <AppText color="textSecondary">{t('dates.empty', { name: friendName })}</AppText>
            ) : null}
            {dates.map((date, index) => (
              <ImportantDateRow
                key={date.id}
                testID={`date-row-${index}`}
                isFirst={index === 0}
                date={date}
                onPress={() => onEditDate(date.id)}
              />
            ))}
          </View>
          <View testID="brief-relations">
            <SectionHeading
              testID="heading-relations"
              icon="people-outline"
              title={t('brief.relations')}
              action={
                <TextButton
                  testID="add-relation"
                  label={t('brief.addRelation')}
                  accessibilityLabel={t('brief.addRelationA11y')}
                  onPress={onAddRelation}
                />
              }
            />
            {relations.length === 0 ? (
              <AppText color="textSecondary">
                {t('brief.relationsEmpty', { name: friendName })}
              </AppText>
            ) : null}
            {relations.map((relation) => (
              <RelationRow
                key={relation.id}
                relation={relation}
                onPress={() => onEditRelation(relation.id)}
              />
            ))}
          </View>
          <View
            testID="brief-notes"
            style={{ gap: theme.space.md }}
            onLayout={(e) => {
              notesTop.current = e.nativeEvent.layout.y;
            }}
          >
            <SectionHeading icon="document-text-outline" title={t('brief.notes')} />
            {open.filterTags.length > 0 ? (
              <TagFilter tags={open.filterTags} active={tag} onChange={filterBy} />
            ) : null}
            {shown.length === 0 ? (
              <AppText color="textSecondary">
                {tag === null
                  ? t('brief.notesEmpty', { name: friendName })
                  : t('brief.filterEmpty', { tag })}
              </AppText>
            ) : null}
            {shown.length === 0 && tag !== null ? (
              <TextButton label={t('brief.showAll')} onPress={() => filterBy(null)} />
            ) : null}
            {shown.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                formats={formats}
                highlighted={highlighted === note.id}
                onSetDone={onSetDone}
                onEdit={() => onEditNote(note.id)}
                onDelete={() => onDeleteNote(note.id)}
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
function notesUpTo(
  notes: BriefNote[],
  pages: number,
  tag: string | null,
): { shown: ShownNote[]; hasMore: boolean } {
  const all = Array.from({ length: pages }, (_, page) => briefNotesPage(notes, { page, tag }));
  return { shown: all.flatMap((page) => page.notes), hasMore: all.at(-1)?.hasMore ?? false };
}

/** How many pages it takes to show this Note under `tag`; null if the filter hides it. */
function pagesUntil(notes: BriefNote[], noteId: string, tag: string | null) {
  for (let pages = 1; ; pages += 1) {
    const { shown, hasMore } = notesUpTo(notes, pages, tag);
    if (shown.some(({ id }) => id === noteId)) return { pages, tag };
    if (!hasMore) return null;
  }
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
  action,
  testID,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  count?: number;
  action?: ReactNode;
  testID?: string;
}) {
  const theme = useTheme();
  const heading = (
    <View style={[styles.heading, action ? styles.shrink : styles.fill, { gap: theme.space.sm }]}>
      {/* Hidden: a screen reader would try to read the icon font's glyph. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name={icon} size={theme.size.icon} color={theme.colors.textSecondary} />
      </View>
      <AppText
        variant="heading"
        accessibilityRole="header"
        style={action ? styles.shrink : styles.fill}
      >
        {title}
      </AppText>
      {count > 0 ? (
        <AppText variant="footnote" color="textSecondary">
          {count}
        </AppText>
      ) : null}
    </View>
  );
  return (
    <View
      testID={testID}
      style={[styles.headingRow, { columnGap: theme.space.sm, paddingBottom: theme.space.xs }]}
    >
      {heading}
      {action}
    </View>
  );
}

function ArchivedBanner({ name, onUnarchive }: { name: string; onUnarchive: () => void }) {
  const theme = useTheme();
  const largeText = useLargeText();
  return (
    <View
      style={[
        largeText ? styles.stacked : styles.heading,
        {
          gap: largeText ? 0 : theme.space.md,
          paddingHorizontal: theme.space.md,
          borderRadius: theme.radius.md,
          backgroundColor: theme.colors.surfaceMuted,
        },
      ]}
    >
      <AppText
        variant="callout"
        style={[!largeText && styles.fill, { paddingVertical: theme.space.md }]}
      >
        {t('brief.archivedBanner', { name })}
      </AppText>
      <TextButton label={t('brief.menu.unarchive')} onPress={onUnarchive} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
  // With large text the action goes below the title when they don't fit side by side.
  headingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stacked: { alignItems: 'flex-start' },
});
