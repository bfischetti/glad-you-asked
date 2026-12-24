import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFriend, type FriendListItem } from '@/db/friends';
import { saveStandaloneNote } from '@/db/notes';
import { listTagUses } from '@/db/tags';
import {
  backspaceAtStart,
  mergesOnBackspace,
  splitBullet,
  type EditorState,
  type TextSelection,
} from '@/domain/capture';
import { toLocalDate } from '@/domain/localDate';
import { chipTags, insertTag } from '@/domain/tagChips';
import { parseBullet } from '@/domain/tags';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { SpokeOnChip } from '@/ui/SpokeOnChip';
import { TagChips } from '@/ui/TagChips';

type Focus = EditorState['focus'];

/** Capture: write the Bullets of one Standalone note (docs/design/screens/03). */
export default function CaptureScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const { friendId } = useLocalSearchParams<{ friendId: string }>();

  const [friend, setFriend] = useState<FriendListItem | null>(null);
  const [spokeOn, setSpokeOn] = useState(() => toLocalDate(new Date()));
  const [bullets, setBullets] = useState<readonly string[]>(['']);
  /** The Bullet the cursor is in, or was last in; Tag chips act on it. */
  const [focused, setFocused] = useState(0);
  const [tags, setTags] = useState(() => chipTags([]));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  /** Where the cursor goes once an edit other than typing changes the Bullets. */
  const pendingFocus = useRef<Focus | null>({ index: 0, cursor: 0 });
  const selections = useRef<TextSelection[]>([]);
  /** Each Bullet's latest text change and the selection just before it (see mergesOnBackspace). */
  const lastChanges = useRef<({ at: number; selectionBefore: TextSelection } | null)[]>([]);
  const savingRef = useRef(false);

  useEffect(() => {
    if (friendId) getFriend(db, friendId).then(setFriend, () => setFriend(null));
  }, [db, friendId]);

  // If this fails the fixed Tags are still there, so there is nothing to tell the owner.
  useEffect(() => {
    listTagUses(db).then(
      (uses) => setTags(chipTags(uses)),
      () => {},
    );
  }, [db]);

  // The cursor is moved only on open and after Return, Backspace-at-start or a Tag chip,
  // never while typing.
  useEffect(() => {
    const focus = pendingFocus.current;
    if (!focus) return;
    pendingFocus.current = null;
    const input = inputs.current[focus.index];
    input?.focus();
    input?.setSelection?.(focus.cursor, focus.cursor);
    selections.current[focus.index] = { start: focus.cursor, end: focus.cursor };
  }, [bullets]);

  const apply = (edit: (state: EditorState) => EditorState, index: number) => {
    const selection = selections.current[index] ?? { start: 0, end: 0 };
    // Bullets shift after a split or merge, so per-Bullet history no longer applies.
    lastChanges.current = [];
    const next = edit({
      bullets,
      focus: { index, cursor: selection.start, selectionEnd: selection.end },
    });
    if (next.bullets !== bullets) {
      pendingFocus.current = next.focus;
      setBullets(next.bullets);
    }
  };

  const hasText = bullets.some((b) => b.trim() !== '');

  const close = useCallback(() => {
    if (!hasText) {
      router.back();
      return;
    }
    Alert.alert(t('capture.discard.title'), undefined, [
      { text: t('capture.discard.keep'), style: 'cancel' },
      { text: t('capture.discard.confirm'), style: 'destructive', onPress: () => router.back() },
    ]);
  }, [hasText, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const save = async () => {
    // A ref, not state: a second tap can arrive before the re-render.
    if (!friendId || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await saveStandaloneNote(db, { friendId, spokeOn, bullets });
      router.back();
    } catch {
      setFailed(true);
      setSaving(false);
      savingRef.current = false;
    }
  };

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <KeyboardFrame>
        <View style={{ paddingHorizontal: theme.size.screenPadding }}>
          <ModalHeader onClose={close} />
          {failed ? (
            <ErrorBanner message={t('capture.error.save')} onRetry={() => void save()} />
          ) : null}
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: theme.size.screenPadding,
            paddingBottom: theme.space.xl,
            gap: theme.space.md,
          }}
        >
          <AppText variant="title" accessibilityRole="header">
            {friend ? t('capture.prompt', { name: friend.name }) : ''}
          </AppText>
          <SpokeOnChip value={spokeOn} onChange={setSpokeOn} />

          <View style={{ gap: theme.space.xs }}>
            {bullets.map((text, index) => (
              <View key={index} style={[styles.bullet, { gap: theme.space.sm }]}>
                <AppText color="textSecondary" importantForAccessibility="no">
                  •
                </AppText>
                <TextInput
                  ref={(input) => {
                    inputs.current[index] = input;
                  }}
                  testID={`bullet-${index}`}
                  accessibilityLabel={t('capture.bulletA11y', { index: index + 1 })}
                  multiline
                  submitBehavior="submit"
                  returnKeyType="next"
                  value={text}
                  placeholder={
                    index === 0 && bullets.length === 1 ? t('capture.placeholder') : undefined
                  }
                  placeholderTextColor={theme.colors.textPlaceholder}
                  onFocus={() => setFocused(index)}
                  onChangeText={(value) => {
                    lastChanges.current[index] = {
                      at: Date.now(),
                      selectionBefore: selections.current[index] ?? { start: 0, end: 0 },
                    };
                    setBullets((prev) => prev.map((b, i) => (i === index ? value : b)));
                  }}
                  onSelectionChange={(e) => {
                    selections.current[index] = e.nativeEvent.selection;
                  }}
                  onSubmitEditing={() => apply(splitBullet, index)}
                  onKeyPress={(e) => {
                    if (
                      e.nativeEvent.key === 'Backspace' &&
                      mergesOnBackspace({
                        selection: selections.current[index] ?? { start: 0, end: 0 },
                        lastChange: lastChanges.current[index] ?? null,
                        now: Date.now(),
                      })
                    ) {
                      apply(backspaceAtStart, index);
                    }
                  }}
                  style={[
                    theme.type.body,
                    styles.input,
                    { color: theme.colors.text, minHeight: theme.size.minTapTarget },
                  ]}
                />
              </View>
            ))}
          </View>
        </ScrollView>

        <View
          style={[
            styles.accessory,
            {
              backgroundColor: theme.colors.surfaceMuted,
              paddingRight: theme.size.screenPadding,
              paddingVertical: theme.space.sm,
              gap: theme.space.sm,
            },
          ]}
        >
          <TagChips
            tags={tags}
            selected={parseBullet(bullets[focused] ?? '').tags}
            onPress={(tag) => apply((state) => insertTag(state, tag), focused)}
          />
          <PrimaryButton
            testID="capture-save"
            size="compact"
            label={t('capture.save')}
            onPress={() => void save()}
            disabled={saving || !friendId}
          />
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start' },
  input: { flex: 1, paddingVertical: 12, textAlignVertical: 'top' },
  accessory: { flexDirection: 'row', alignItems: 'center' },
});
