import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addFriend, listFriends, unarchiveFriend, type FriendListItem } from '@/db/friends';
import { searchFriends, type FriendSearchResult } from '@/domain/friendSearch';
import { orderFriendsForHome } from '@/domain/lastInTouch';
import { toLocalDate } from '@/domain/localDate';
import { returnKeyAction, togglePicked } from '@/domain/writeAbout';
import { t } from '@/i18n';
import { friendDetail } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { captureRoute } from '@/ui/captureRoute';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { FriendRow, RowSeparator } from '@/ui/FriendRow';
import { haptic } from '@/ui/haptics';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { PickedFriends } from '@/ui/PickedFriends';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { SpokeOnChip } from '@/ui/SpokeOnChip';

const RECENT_COUNT = 8;

type Row = FriendSearchResult<FriendListItem>;

/** "Write about…": find or add Friends, then one Capture screen each (docs/design/screens/02). */
export default function WriteAboutScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const [friends, setFriends] = useState<FriendListItem[] | null>(null);
  const [query, setQuery] = useState('');
  /** Friend ids in the order picked, which is the order of the Capture screens. */
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [spokeOn, setSpokeOn] = useState(() => toLocalDate(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  /** A ref, not state: a second tap or Return can arrive before the re-render. */
  const pendingRef = useRef(false);
  const openedRef = useRef(false);
  const today = toLocalDate(new Date());

  useEffect(() => {
    listFriends(db).then(setFriends, () => {
      setFriends([]);
      setReadFailed(true);
    });
  }, [db]);

  const trimmed = query.trim();
  const rows: Row[] = useMemo(() => {
    if (friends === null) return [];
    if (trimmed === '') {
      return orderFriendsForHome(friends)
        .slice(0, RECENT_COUNT)
        .map((friend) => ({ type: 'friend', friend }));
    }
    return searchFriends(friends, query);
  }, [friends, query, trimmed]);

  const openCapture = (friendIds: readonly string[]) => {
    if (openedRef.current) return;
    openedRef.current = true;
    router.replace(captureRoute(friendIds, spokeOn));
  };

  const toggle = (friendId: string) => {
    haptic('selection');
    setPicked((prev) => togglePicked(prev, friendId));
    setQuery('');
  };

  /** Runs one write at a time; taps and Returns while it's pending do nothing. */
  const once = async (name: string, write: () => Promise<void>) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      await write();
    } catch {
      setError(t('write.error.add', { name }));
    }
    pendingRef.current = false;
    setPending(false);
  };

  /** Adds the Friend, then hands them to `then`: pick them, or go straight to Capture. */
  const add = (name: string, then: (friendId: string) => void) =>
    once(name, async () => {
      const added = await addFriend(db, name);
      setFriends((prev) => [...(prev ?? []), added]);
      then(added.id);
    });

  const unarchiveAndPick = (friend: FriendListItem) =>
    once(friend.name, async () => {
      await unarchiveFriend(db, friend.id);
      setFriends((prev) =>
        (prev ?? []).map((f) => (f.id === friend.id ? { ...f, archived: false } : f)),
      );
      toggle(friend.id);
    });

  const onRow = (row: Row) => {
    if (pendingRef.current) return;
    if (row.type === 'add') void add(row.name, toggle);
    else if (row.type === 'archived') void unarchiveAndPick(row.friend);
    else toggle(row.friend.id);
  };

  /** The shortcut for the usual case, one Friend: type the name, Return, write. */
  const onReturn = () => {
    if (pendingRef.current || picked.length > 0) return;
    const action = returnKeyAction(rows);
    if (action?.type === 'add') void add(action.name, (id) => openCapture([id]));
    else if (action?.type === 'pick') openCapture([action.friend.id]);
  };

  const pickedFriends = picked.flatMap((id) => friends?.find((f) => f.id === id) ?? []);
  const noFriendsYet = !readFailed && friends !== null && friends.length === 0 && trimmed === '';

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader title={t('write.title')} onClose={() => router.back()} />
        <View
          style={[
            styles.search,
            {
              backgroundColor: theme.colors.surfaceMuted,
              borderRadius: theme.radius.md,
              paddingHorizontal: theme.space.md,
              minHeight: theme.size.minTapTarget,
              gap: theme.space.sm,
            },
          ]}
        >
          <Ionicons name="search" size={theme.size.iconSmall} color={theme.colors.textSecondary} />
          <TextInput
            testID="write-search"
            autoFocus
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={onReturn}
            submitBehavior="submit"
            returnKeyType="go"
            autoCorrect={false}
            autoCapitalize="words"
            placeholder={t('write.searchPlaceholder')}
            placeholderTextColor={theme.colors.textPlaceholder}
            accessibilityLabel={t('write.searchPlaceholder')}
            style={[theme.type.body, styles.input, { color: theme.colors.text }]}
          />
        </View>
        {readFailed ? <ErrorBanner message={t('home.error.title')} /> : null}
        {error ? <ErrorBanner message={error} /> : null}
      </View>
      <PickedFriends
        friends={pickedFriends}
        onUnpick={(id) => setPicked((prev) => togglePicked(prev, id))}
      />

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
              <ResultRow
                row={item}
                today={today}
                onPress={onRow}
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

function ResultRow({
  row,
  today,
  onPress,
  disabled,
  picked,
}: {
  row: Row;
  today: string;
  onPress: (row: Row) => void;
  disabled: boolean;
  picked: boolean;
}) {
  const theme = useTheme();
  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    styles.row,
    {
      minHeight: row.type === 'friend' ? theme.size.rowMinHeight : theme.size.minTapTarget,
      paddingHorizontal: theme.size.screenPadding,
      paddingVertical: theme.space.sm,
      gap: theme.space.md,
      backgroundColor: pressed ? theme.colors.surfacePressed : 'transparent',
    },
  ];

  if (row.type === 'add') {
    const label = t(row.another ? 'write.addAnother' : 'write.add', { name: row.name });
    return (
      <Pressable
        accessibilityRole="button"
        // Without it, the icon's glyph becomes part of the name read out.
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        testID="write-add"
        onPress={() => onPress(row)}
        style={rowStyle}
      >
        <Ionicons
          name="person-add-outline"
          size={theme.size.icon}
          color={theme.colors.accentText}
        />
        <AppText color="accentText" style={styles.grow}>
          {label}
        </AppText>
      </Pressable>
    );
  }

  if (row.type === 'archived') {
    return (
      <Pressable accessibilityRole="button" onPress={() => onPress(row)} style={rowStyle}>
        <AppText color="accentText" style={styles.grow}>
          {t('write.archivedMatch', { name: row.friend.name })}
        </AppText>
      </Pressable>
    );
  }

  return (
    <FriendRow
      name={row.friend.name}
      detail={friendDetail(row.friend, today)}
      picked={picked}
      onPress={() => onPress(row)}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  search: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, paddingVertical: 0 },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  centred: { textAlign: 'center' },
});
