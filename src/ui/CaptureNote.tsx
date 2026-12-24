import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getFriend, type FriendListItem } from '@/db/friends';
import { listTagUses } from '@/db/tags';
import {
  backspaceAtStart,
  mergesOnBackspace,
  splitBullet,
  type EditedBullet,
  type EditorState,
  type TextSelection,
} from '@/domain/capture';
import type { NoteToEdit } from '@/db/notes';
import type { LocalDate } from '@/domain/localDate';
import { chipTags, insertTag } from '@/domain/tagChips';
import { parseBullet } from '@/domain/tags';
import { t } from '@/i18n';
import { isLocked } from '@/security/appLock';
import { useTheme } from '@/theme/useTheme';
import { AppText } from './AppText';
import { ErrorBanner } from './ErrorBanner';
import { KeyboardFrame } from './KeyboardFrame';
import { ModalHeader } from './ModalHeader';
import { PrimaryButton } from './PrimaryButton';
import { SpokeOnChip } from './SpokeOnChip';
import { TagChips } from './TagChips';
import { useRevealBullet } from './useRevealBullet';

type Focus = EditorState['focus'];

/**
 * How long Next, Save and Skip do nothing after a screen opens. They sit where the tap that
 * opened it was, so a double tap would otherwise skip a Friend unseen.
 */
const DOUBLE_TAP_GUARD_MS = 600;

/** Above and below a Bullet's text, so it is easy to tap. Its dot starts as low. */
const INPUT_PADDING = 12;

interface CaptureNoteProps {
  friendId: string;
  /** Which Friend this is (from 1) when there are several; adds the counter and Skip. */
  position?: { readonly index: number; readonly total: number };
  /** Set when editing a saved Note instead of writing a new one. */
  editing?: {
    readonly bullets: NoteToEdit['bullets'];
    /** Offered instead of Save once no Bullet has text. */
    readonly onDelete: () => void;
  };
  spokeOn: LocalDate;
  /** Left out for a Note that belongs to a Meetup: the date is then only shown. */
  onSpokeOnChange?: (date: LocalDate) => void;
  /** Writes the Note. When it fails, the text stays on screen with an error. */
  onSave: (bullets: readonly EditedBullet[]) => Promise<void>;
  /** Goes on without saving. Only offered when there are several Friends. */
  onSkip: () => void;
  onCancel: () => void;
}

/** Write or edit the Bullets of one Note about one Friend (docs/design/screens/03). */
export function CaptureNote({
  friendId,
  position,
  editing,
  spokeOn,
  onSpokeOnChange,
  onSave,
  onSkip,
  onCancel,
}: CaptureNoteProps) {
  const db = useSQLiteContext();
  const theme = useTheme();

  const [friend, setFriend] = useState<FriendListItem | null>(null);
  const [initial] = useState(() => ({
    texts: editing?.bullets.map(({ text }) => text) ?? [''],
    doneIds: new Set(editing?.bullets.filter(({ done }) => done).map(({ id }) => id)),
    spokeOn,
  }));
  const [bullets, setBullets] = useState<readonly string[]>(initial.texts);
  /** Which stored Bullet each one is; null for new ones. */
  const [ids, setIds] = useState<readonly (string | null)[]>(
    () => editing?.bullets.map(({ id }) => id) ?? [null],
  );
  /** The Bullet the cursor is in, or was last in; Tag chips act on it. */
  const [focused, setFocused] = useState(initial.texts.length - 1);
  const [tags, setTags] = useState(() => chipTags([]));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  /** Where the cursor goes once an edit other than typing changes the Bullets. */
  const pendingFocus = useRef<Focus | null>({
    index: initial.texts.length - 1,
    cursor: initial.texts.at(-1)?.length ?? 0,
  });
  const selections = useRef<TextSelection[]>([]);
  /** Each Bullet's latest text change and the selection just before it (see mergesOnBackspace). */
  const lastChanges = useRef<({ at: number; selectionBefore: TextSelection } | null)[]>([]);
  const { scroll, reveal, onScroll, onViewLayout, onListLayout, onBulletLayout } =
    useRevealBullet();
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
    // On open, Android leaves it to autoFocus: the screen isn't in the window yet, so this would
    // move the focus without opening the keyboard.
    if (bullets !== initial.texts || Platform.OS !== 'android') input?.focus();
    input?.setSelection?.(focus.cursor, focus.cursor);
    selections.current[focus.index] = { start: focus.cursor, end: focus.cursor };
  }, [bullets, initial]);

  const showBullet = (index: number) =>
    reveal(index, (selections.current[index]?.end ?? 0) >= (bullets[index]?.length ?? 0));

  const apply = (edit: (state: EditorState) => EditorState, index: number) => {
    const selection = selections.current[index] ?? { start: 0, end: 0 };
    // Bullets shift after a split or merge, so per-Bullet history no longer applies.
    lastChanges.current = [];
    const next = edit({
      bullets,
      ids,
      doneIds: initial.doneIds,
      focus: { index, cursor: selection.start, selectionEnd: selection.end },
    });
    if (next.bullets !== bullets) {
      pendingFocus.current = next.focus;
      setBullets(next.bullets);
      setIds(next.ids ?? []);
    }
  };

  /** Only an empty Note's one Bullet has it. */
  const showsPlaceholder = bullets.length === 1 && bullets[0] === '';
  const hasText = bullets.some((b) => b.trim() !== '');
  const isEdit = editing !== undefined;
  const hasChanges = isEdit
    ? spokeOn !== initial.spokeOn ||
      bullets.length !== initial.texts.length ||
      bullets.some((text, i) => text !== initial.texts[i])
    : hasText;

  const close = useCallback(() => {
    if (!hasChanges) {
      onCancel();
      return;
    }
    Alert.alert(t(isEdit ? 'capture.discard.editTitle' : 'capture.discard.title'), undefined, [
      { text: t('capture.discard.keep'), style: 'cancel' },
      {
        text: t('capture.discard.confirm'),
        style: 'destructive',
        // On iOS, App lock can't cover a dialog that is already open.
        onPress: () => !isLocked() && onCancel(),
      },
    ]);
  }, [hasChanges, isEdit, onCancel]);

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
      await onSave(bullets.map((text, i) => ({ id: ids[i] ?? null, text })));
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
          {failed && (hasText || !isEdit) ? (
            <ErrorBanner message={t('capture.error.save')} onRetry={() => void save()} />
          ) : null}
        </View>

        <ScrollView
          ref={scroll}
          testID="capture-scroll"
          onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          // Also when the keyboard opens, which makes it shorter.
          onLayout={(e) => {
            onViewLayout(e);
            showBullet(focused);
          }}
          onContentSizeChange={() => showBullet(focused)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: theme.size.screenPadding,
            paddingBottom: theme.space.xl,
            gap: theme.space.md,
          }}
        >
          <AppText variant="title" accessibilityRole="header">
            {friend ? (isEdit ? friend.name : t('capture.prompt', { name: friend.name })) : ''}
          </AppText>
          <View style={{ gap: theme.space.xs }}>
            <SpokeOnChip value={spokeOn} onChange={onSpokeOnChange} />
            {position?.index === 1 && onSpokeOnChange ? (
              <AppText variant="footnote" color="textSecondary">
                {t('capture.appliesToAll', { count: position.total })}
              </AppText>
            ) : null}
          </View>

          <View style={{ gap: theme.space.xs }} onLayout={onListLayout}>
            {bullets.map((text, index) => (
              <View
                key={index}
                testID={`bullet-row-${index}`}
                // When it wraps, its new height arrives after the content's new size.
                onLayout={(e) => {
                  onBulletLayout(index, e);
                  if (index === focused) showBullet(index);
                }}
                style={[styles.bullet, { gap: theme.space.sm }]}
              >
                <AppText color="textSecondary" importantForAccessibility="no" style={styles.dot}>
                  •
                </AppText>
                <View style={styles.text}>
                  <TextInput
                    ref={(input) => {
                      inputs.current[index] = input;
                    }}
                    testID={`bullet-${index}`}
                    accessibilityLabel={t('capture.bulletA11y', { index: index + 1 })}
                    // Only on open: later the effect above moves the cursor.
                    autoFocus={bullets === initial.texts && index === bullets.length - 1}
                    multiline
                    submitBehavior="submit"
                    returnKeyType="next"
                    value={text}
                    accessibilityHint={
                      index === 0 && bullets.length === 1 ? t('capture.placeholder') : undefined
                    }
                    onFocus={() => {
                      setFocused(index);
                      showBullet(index);
                    }}
                    onChangeText={(value) => {
                      showBullet(index);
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
                      showsPlaceholder && StyleSheet.absoluteFill,
                    ]}
                  />
                  {/* Not the input's own placeholder: iOS reuses the last Friend's inputs, and
                    after a Note with several Bullets it stayed hidden. It sets the height, as it
                    wraps at large text sizes. */}
                  {showsPlaceholder ? (
                    <View
                      pointerEvents="none"
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={[styles.placeholder, { minHeight: theme.size.minTapTarget }]}
                    >
                      <AppText color="textPlaceholder">{t('capture.placeholder')}</AppText>
                    </View>
                  ) : null}
                </View>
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
          {editing && !hasText ? (
            <PrimaryButton
              testID="capture-delete"
              size="compact"
              destructive
              label={t('capture.deleteNote')}
              onPress={editing.onDelete}
            />
          ) : (
            <PrimaryButton
              testID="capture-save"
              size="compact"
              label={t(
                position && position.index < position.total ? 'capture.next' : 'capture.save',
              )}
              onPress={() => {
                if (!isDoubleTap()) void save();
              }}
              disabled={saving}
            />
          )}
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start' },
  dot: { paddingTop: INPUT_PADDING },
  text: { flex: 1 },
  placeholder: { paddingVertical: INPUT_PADDING },
  input: { paddingVertical: INPUT_PADDING, textAlignVertical: 'top' },
  accessory: { flexDirection: 'row', alignItems: 'center' },
});
