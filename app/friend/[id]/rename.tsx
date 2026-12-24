import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { listFriends, renameFriend, type FriendListItem } from '@/db/friends';
import { findNamesake } from '@/domain/friendSearch';
import { tidyText } from '@/domain/tidyText';
import { t } from '@/i18n';
import { refreshNotificationsForFriend } from '@/notifications/reminders';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { haptic } from '@/ui/haptics';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { TextField } from '@/ui/TextField';

type Load =
  'loading' | 'failed' | 'notFound' | { friend: FriendListItem; friends: FriendListItem[] };

/** Rename a Friend (docs/design/screens/09). */
export default function RenameFriendScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const navigation = useNavigation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>('loading');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Refs, not state: a second tap can arrive before the re-render. */
  const busy = useRef(false);
  const closed = useRef(false);

  const read = useCallback(() => {
    listFriends(db).then(
      (friends) => {
        const friend = friends.find((f) => f.id === id);
        setLoad(friend ? { friend, friends } : 'notFound');
        setName(friend?.name ?? '');
      },
      () => setLoad('failed'),
    );
  }, [db, id]);
  useEffect(read, [read]);

  /** Once, and not if the owner already left while it was saving: that would close the Brief. */
  const close = () => {
    if (closed.current || !navigation.isFocused()) return;
    closed.current = true;
    router.back();
  };

  const loaded = typeof load === 'object' ? load : null;
  const newName = tidyText(name);
  const canSave = loaded !== null && newName !== '' && newName !== loaded.friend.name;
  const namesake = loaded && canSave ? findNamesake(loaded.friends, newName, id) : undefined;

  const save = async () => {
    if (!canSave || busy.current || closed.current) return;
    busy.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await renameFriend(db, id, newName);
    } catch {
      haptic('error');
      setFailed(true);
      setSaving(false);
      busy.current = false;
      return;
    }
    // The name is saved either way; what fails here is tried again when the app next opens.
    refreshNotificationsForFriend(db, id).catch(() => {});
    close();
  };

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader
          title={t('friend.renameTitle')}
          onClose={close}
          action={
            loaded
              ? {
                  label: t('common.save'),
                  onPress: () => void save(),
                  disabled: !canSave || saving,
                  testID: 'rename-save',
                }
              : undefined
          }
        />
        {failed && loaded ? (
          <ErrorBanner message={t('friend.error.rename', { name: loaded.friend.name })} />
        ) : null}
      </View>
      {loaded ? (
        <KeyboardFrame>
          <ScrollView
            style={styles.fill}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: theme.size.screenPadding,
              paddingVertical: theme.space.lg,
              gap: theme.space.sm,
            }}
          >
            <TextField
              testID="rename-name"
              label={t('friend.name')}
              hideLabel
              value={name}
              onChangeText={setName}
              autoFocus
              selectTextOnFocus
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={() => void save()}
            />
            {namesake ? (
              <AppText variant="footnote" color="textSecondary" accessibilityLiveRegion="polite">
                {t('friend.renameDuplicate', { name: namesake.name })}
              </AppText>
            ) : null}
          </ScrollView>
        </KeyboardFrame>
      ) : load === 'loading' ? (
        <SkeletonRows />
      ) : load === 'notFound' ? (
        <ScreenMessage
          title={t('brief.notFound')}
          action={{ label: t('common.goHome'), onPress: () => router.dismissTo('/') }}
        />
      ) : (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: read }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
