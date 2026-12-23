import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFriend, type FriendListItem } from '@/db/friends';
import { listTagUses } from '@/db/tags';
import {
  backspaceAtStart,
  mergesOnBackspace,
  splitBullet,
  type EditorState,
  type TextSelection,
} from '@/domain/capture';
import type { LocalDate } from '@/domain/localDate';
import { chipTags, insertTag } from '@/domain/tagChips';
import { parseBullet } from '@/domain/tags';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from './AppText';
import { ErrorBanner } from './ErrorBanner';
import { KeyboardFrame } from './KeyboardFrame';
import { ModalHeader } from './ModalHeader';
import { PrimaryButton } from './PrimaryButton';
import { SpokeOnChip } from './SpokeOnChip';
import { TagChips } from './TagChips';

type Focus = EditorState['focus'];

/**
 * How long Next, Save and Skip do nothing after a screen opens. They sit where the tap that
 * opened it was, so a double tap would otherwise skip a Friend unseen.
 */
const DOUBLE_TAP_GUARD_MS = 600;

interface CaptureNoteProps {
  friendId: string;
  /** Which Friend this is (from 1) when there are several; adds the counter and Skip. */
  position?: { readonly index: number; readonly total: number };
  spokeOn: LocalDate;
  onSpokeOnChange: (date: LocalDate) => void;
  /** Writes the Note. When it fails, the text stays on screen with an error. */
  onSave: (bullets: readonly string[]) => Promise<void>;
  /** Goes on without saving. Only offered when there are several Friends. */
  onSkip: () => void;
  onCancel: () => void;
}

/** Write the Bullets of one Note about one Friend (docs/design/screens/03). */
export function CaptureNote({
  friendId,
  position,
  spokeOn,
  onSpokeOnChange,
  onSave,
  onSkip,
  onCancel,
}: CaptureNoteProps) {
  const db = useSQLiteContext();
  const theme = useTheme();

  const [friend, setFriend] = useState<FriendListItem | null>(null);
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
  const openedAt = useRef(0);

  useEffect(() => {
    openedAt.current = performance.now();
  }, []);

  // Not Date.now(): if the phone's clock were set back, the buttons would stop working.
  const isDoubleTap = () => performance.now() - openedAt.current < DOUBLE_TAP_GUARD_MS;

  useEffect(() => {
    getFriend(db, friendId).then(setFriend, () => setFriend(null));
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
      onCancel();
      return;
    }
    Alert.alert(t('capture.discard.title'), undefined, [
      { text: t('capture.discard.keep'), style: 'cancel' },
      { text: t('capture.discard.confirm'), style: 'destructive', onPress: onCancel },
    ]);
  }, [hasText, onCancel]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const save = async () => {
    // A ref, not state: a second tap can arrive before the re-render.
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await onSave(bullets);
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
          <ModalHeader
            onClose={close}
            title={position ? t('capture.counter', position) : undefined}
            titleA11y={position ? t('capture.counterA11y', position) : undefined}
            action={
              position
                ? {
                    label: t('capture.skip'),
                    onPress: () => {
                      if (!isDoubleTap()) onSkip();
                    },
                    disabled: saving,
                    testID: 'capture-skip',
                  }
                : undefined
            }
          />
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
          <View style={{ gap: theme.space.xs }}>
            <SpokeOnChip value={spokeOn} onChange={onSpokeOnChange} />
            {position?.index === 1 ? (
              <AppText variant="footnote" color="textSecondary">
                {t('capture.appliesToAll', { count: position.total })}
              </AppText>
            ) : null}
          </View>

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
            label={t(position && position.index < position.total ? 'capture.next' : 'capture.save')}
            onPress={() => {
              if (!isDoubleTap()) void save();
            }}
            disabled={saving}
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
