import { useCallback, useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
  BackHandler,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RelationDetails } from '@/db/relations';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { confirm } from './dialogs';
import { ErrorBanner } from './ErrorBanner';
import { haptic } from './haptics';
import { KeyboardFrame } from './KeyboardFrame';
import { ModalHeader } from './ModalHeader';
import { TextButton } from './TextButton';

interface RelationFormProps {
  friendName: string;
  /** Empty fields to add one. */
  initial: RelationDetails;
  /** Saves and closes the form. When it fails, the form stays with an error. */
  onSave: (details: RelationDetails) => Promise<void>;
  /** Removes it and closes the form. Only when editing. */
  onRemove?: () => Promise<void>;
  onClose: () => void;
}

/** Add, edit or remove one Relation (docs/design/screens/06). */
export function RelationForm({
  friendName,
  initial,
  onSave,
  onRemove,
  onClose,
}: RelationFormProps) {
  const theme = useTheme();
  const [details, setDetails] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  /** A ref, not state: a second tap can arrive before the re-render. */
  const busy = useRef(false);
  const relationInput = useRef<ComponentRef<typeof TextInput>>(null);
  const noteInput = useRef<ComponentRef<typeof TextInput>>(null);

  const isValid = details.name.trim() !== '';
  const hasChanges =
    details.name !== initial.name ||
    details.relation !== initial.relation ||
    details.note !== initial.note;

  /**
   * One save, removal or question at a time. `work` resolves to whether the form is closing:
   * it stays on screen for a moment, and nothing may run again in it.
   */
  const run = useCallback(async (work: () => Promise<boolean>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      busy.current = await work();
    } catch {
      haptic('error');
      setFailed(true);
      setSaving(false);
      busy.current = false;
    }
  }, []);

  const save = () => {
    if (!isValid) return;
    void run(async () => {
      setSaving(true);
      setFailed(false);
      await onSave(details);
      return true;
    });
  };

  const remove = (removeIt: () => Promise<void>) =>
    void run(async () => {
      const agreed = await confirm({
        title: t('relation.removeTitle', { relation: initial.name, friend: friendName }),
        confirmLabel: t('relation.removeConfirm'),
        destructive: true,
      });
      if (agreed) await removeIt();
      return agreed;
    });

  const close = useCallback(
    () =>
      void run(async () => {
        const agreed =
          !hasChanges ||
          (await confirm({
            title: t('relation.discardTitle'),
            confirmLabel: t('common.discard'),
            cancelLabel: t('relation.keepEditing'),
            destructive: true,
          }));
        if (agreed) onClose();
        return agreed;
      }),
    [hasChanges, onClose, run],
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const set = (field: keyof RelationDetails) => (text: string) =>
    setDetails((prev) => ({ ...prev, [field]: text }));

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <View>
          <ModalHeader
            title={t(onRemove ? 'relation.editTitle' : 'relation.addTitle')}
            onClose={close}
            action={{
              label: t('common.save'),
              onPress: save,
              disabled: !isValid || saving,
              testID: 'relation-save',
            }}
          />
          <AppText variant="footnote" color="textSecondary" style={styles.subtitle}>
            {t('relation.subtitle', { name: friendName })}
          </AppText>
        </View>
        {failed ? <ErrorBanner message={t('relation.error.save')} /> : null}
      </View>
      <KeyboardFrame>
        <ScrollView
          style={styles.fill}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: theme.size.screenPadding,
            paddingVertical: theme.space.lg,
            gap: theme.space.lg,
          }}
        >
          <Field
            testID="relation-name"
            label={t('relation.name')}
            value={details.name}
            onChangeText={set('name')}
            autoFocus={!onRemove}
            autoCapitalize="words"
            onSubmitEditing={() => relationInput.current?.focus()}
          />
          <Field
            ref={relationInput}
            testID="relation-relation"
            label={t('relation.relation')}
            value={details.relation}
            onChangeText={set('relation')}
            autoCapitalize="none"
            placeholder={t('relation.relationPlaceholder')}
            onSubmitEditing={() => noteInput.current?.focus()}
          />
          <Field
            ref={noteInput}
            testID="relation-note"
            label={t('relation.note')}
            value={details.note}
            onChangeText={set('note')}
            placeholder={t('relation.notePlaceholder')}
            lines={3}
            returnKeyType="done"
            onSubmitEditing={save}
          />
          {onRemove ? (
            <TextButton
              testID="relation-remove"
              destructive
              label={t('relation.remove')}
              onPress={() => remove(onRemove)}
            />
          ) : null}
        </ScrollView>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

interface FieldProps extends TextInputProps {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  /** Lines visible before it grows. */
  lines?: number;
}

/** Text wraps, but Return never adds a line. */
function Field({ ref, label, lines = 1, ...input }: FieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const padding = theme.space.md;
  return (
    <View style={{ gap: theme.space.sm }}>
      <AppText variant="callout" color="textSecondary">
        {label}
      </AppText>
      <TextInput
        returnKeyType="next"
        {...input}
        ref={ref}
        accessibilityLabel={label}
        multiline
        submitBehavior="submit"
        placeholderTextColor={theme.colors.textPlaceholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          theme.type.body,
          styles.input,
          {
            color: theme.colors.text,
            backgroundColor: theme.colors.surface,
            borderColor: focused ? theme.colors.accent : theme.colors.borderStrong,
            borderRadius: theme.radius.md,
            minHeight: Math.max(
              theme.size.minTapTarget,
              lines * theme.type.body.lineHeight + 2 * padding,
            ),
            padding,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  subtitle: { textAlign: 'center' },
  input: { borderWidth: 1, textAlignVertical: 'top' },
});
