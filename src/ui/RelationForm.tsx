import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RelationDetails } from '@/db/relations';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { ErrorBanner } from './ErrorBanner';
import { FormScrollView } from './FormScrollView';
import { KeyboardFrame } from './KeyboardFrame';
import { ModalHeader } from './ModalHeader';
import { TextButton } from './TextButton';
import { TextField } from './TextField';
import { useSheetForm } from './useSheetForm';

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
  const relationInput = useRef<ComponentRef<typeof TextInput>>(null);
  const noteInput = useRef<ComponentRef<typeof TextInput>>(null);

  const isValid = details.name.trim() !== '';
  const hasChanges =
    details.name !== initial.name ||
    details.relation !== initial.relation ||
    details.note !== initial.note;

  const { saving, failed, save, removeAfter, close } = useSheetForm({ hasChanges, onClose });
  const saveIfValid = () => {
    if (isValid) save(() => onSave(details));
  };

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
              onPress: saveIfValid,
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
        <FormScrollView>
          <TextField
            testID="relation-name"
            label={t('relation.name')}
            value={details.name}
            onChangeText={set('name')}
            autoFocus={!onRemove}
            autoCapitalize="words"
            onSubmitEditing={() => relationInput.current?.focus()}
          />
          <TextField
            ref={relationInput}
            testID="relation-relation"
            label={t('relation.relation')}
            value={details.relation}
            onChangeText={set('relation')}
            autoCapitalize="none"
            placeholder={t('relation.relationPlaceholder')}
            onSubmitEditing={() => noteInput.current?.focus()}
          />
          <TextField
            ref={noteInput}
            testID="relation-note"
            label={t('relation.note')}
            value={details.note}
            onChangeText={set('note')}
            placeholder={t('relation.notePlaceholder')}
            lines={3}
            returnKeyType="done"
            onSubmitEditing={saveIfValid}
          />
          {onRemove ? (
            <TextButton
              testID="relation-remove"
              destructive
              label={t('relation.remove')}
              onPress={() =>
                removeAfter(
                  {
                    title: t('relation.removeTitle', {
                      relation: initial.name,
                      friend: friendName,
                    }),
                    confirmLabel: t('relation.removeConfirm'),
                    destructive: true,
                  },
                  onRemove,
                )
              }
            />
          ) : null}
        </FormScrollView>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  subtitle: { textAlign: 'center' },
});
