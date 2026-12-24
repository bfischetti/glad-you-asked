import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MeetupNotUpcomingError, type MeetupDetails } from '@/db/meetups';
import { returnKeyAction } from '@/domain/writeAbout';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { everyMinute } from '@/ui/everyMinute';
import { FriendResultRow } from '@/ui/FriendResultRow';
import { FriendSearchBox } from '@/ui/FriendSearchBox';
import { haptic } from '@/ui/haptics';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { PickedFriends } from '@/ui/PickedFriends';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { toLocalDate } from '@/domain/localDate';
import { TextButton } from '@/ui/TextButton';
import { useFriendPicker } from '@/ui/useFriendPicker';

import { ReminderPreview } from './ReminderPreview';
import { WhenFields } from './WhenFields';

interface MeetupFormProps {
  title: string;
  saveLabel: string;
  initial: MeetupDetails;
  /** Asked before saving; false goes back to the form. */
  confirmSave?: (details: MeetupDetails) => Promise<boolean>;
  /** Saves and closes the form. When it fails, the form stays with an error. */
  onSave: (details: MeetupDetails) => Promise<void>;
  /** The Meetup being edited started, or was deleted, while the form was open. */
  onNotUpcoming?: () => void;
  /** Adds "Delete meetup". */
  onDelete?: () => void;
  onClose: () => void;
}

/** Plan or edit a Meetup (docs/design/screens/07): with whom, when, and optionally where. */
export function MeetupForm({
  title,
  saveLabel,
  initial,
  confirmSave,
  onSave,
  onNotUpcoming,
  onDelete,
  onClose,
}: MeetupFormProps) {
  const theme = useTheme();
  const picker = useFriendPicker(useSQLiteContext(), initial.friendIds);
  const [startsAt, setStartsAt] = useState(initial.startsAt);
  const [place, setPlace] = useState(initial.place ?? '');
  const [now, setNow] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  /** A ref, not state: a second tap can arrive before the re-render. */
  const savingRef = useRef(false);

  // The chosen time can pass while the form is open.
  useEffect(() => everyMinute(() => setNow(new Date())), []);
  const past = startsAt <= now;

  const save = async () => {
    if (savingRef.current || picker.isBusy()) return;
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const details = { startsAt, place, friendIds: picker.picked };
      if (!confirmSave || (await confirmSave(details))) {
        await onSave(details);
        return;
      }
    } catch (error) {
      haptic('error');
      const failedAt = new Date();
      setNow(failedAt);
      if (!(error instanceof MeetupNotUpcomingError)) setFailed(true);
      else if (startsAt > failedAt) onNotUpcoming?.();
      // Otherwise the time just passed, and the form now says so.
    }
    savingRef.current = false;
    setSaving(false);
  };

  /** Picks the one obvious result, but never takes out a Friend already picked. */
  const onReturn = () => {
    if (picker.isBusy()) return;
    const action = returnKeyAction(picker.results);
    if (action?.type === 'add') void picker.add(action.name);
    else if (action && !picker.picked.includes(action.friend.id)) picker.toggle(action.friend.id);
  };

  const noFriendsYet = !picker.readFailed && picker.friends?.length === 0 && picker.trimmed === '';

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader title={title} onClose={onClose} />
        {picker.readFailed ? <ErrorBanner message={t('home.error.title')} /> : null}
        {picker.error ? <ErrorBanner message={picker.error} /> : null}
        {failed ? <ErrorBanner message={t('meetup.error.save')} /> : null}
      </View>
      <KeyboardFrame>
        <ScrollView
          style={styles.fill}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: theme.size.screenPadding,
            paddingVertical: theme.space.lg,
            gap: theme.space.xl,
          }}
        >
          <Field label={t('meetup.with')}>
            {picker.pickedFriends.length > 0 ? (
              <PickedFriends wrap friends={picker.pickedFriends} onUnpick={picker.unpick} />
            ) : null}
            <FriendSearchBox
              testID="meetup-search"
              value={picker.query}
              onChangeText={picker.setQuery}
              onSubmitEditing={onReturn}
              returnKeyType="done"
              placeholder={t('meetup.addFriend')}
            />
            {noFriendsYet ? (
              <AppText variant="footnote" color="textSecondary">
                {t('meetup.noFriends')}
              </AppText>
            ) : null}
            {picker.results.length > 0 ? (
              <View
                style={{
                  marginHorizontal: -theme.size.screenPadding,
                  backgroundColor: theme.colors.surface,
                }}
              >
                {picker.results.map((result) => (
                  <FriendResultRow
                    key={result.type === 'add' ? 'add' : `${result.type}:${result.friend.id}`}
                    row={result}
                    today={toLocalDate(now)}
                    onPress={picker.onResult}
                    disabled={picker.pending}
                    picked={result.type === 'friend' && picker.picked.includes(result.friend.id)}
                  />
                ))}
              </View>
            ) : null}
          </Field>

          <Field label={t('meetup.when')}>
            <WhenFields value={startsAt} now={now} past={past} onChange={setStartsAt} />
            {past ? (
              <AppText variant="footnote" color="danger" accessibilityLiveRegion="polite">
                {t('meetup.pastTime')}
              </AppText>
            ) : (
              <ReminderPreview startsAt={startsAt} now={now} />
            )}
          </Field>

          <Field label={t('meetup.where')}>
            <TextInput
              testID="meetup-place"
              value={place}
              onChangeText={setPlace}
              returnKeyType="done"
              accessibilityLabel={t('meetup.where')}
              placeholder={t('meetup.wherePlaceholder')}
              placeholderTextColor={theme.colors.textPlaceholder}
              style={[
                theme.type.body,
                {
                  color: theme.colors.text,
                  backgroundColor: theme.colors.surfaceMuted,
                  borderRadius: theme.radius.md,
                  minHeight: theme.size.minTapTarget,
                  paddingHorizontal: theme.space.md,
                  paddingVertical: theme.space.sm,
                },
              ]}
            />
          </Field>
          {onDelete ? (
            <TextButton
              testID="meetup-delete"
              destructive
              label={t('meetup.delete')}
              onPress={onDelete}
            />
          ) : null}
        </ScrollView>
        <View style={{ paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm }}>
          <PrimaryButton
            testID="meetup-save"
            label={saveLabel}
            disabled={saving || picker.pending || picker.picked.length === 0 || past}
            onPress={() => void save()}
          />
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
