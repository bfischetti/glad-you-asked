import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { t } from '@/i18n';
import { TimingChoices, timingFooters } from '@/settings/TimingChoices';
import { useNotificationTimings } from '@/settings/useNotificationTimings';
import { Section } from '@/ui/GroupedList';
import { Snackbar } from '@/ui/Snackbar';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

/** The checkmark list iOS pushes from Settings; Android uses `TimingDialog` instead. */
export default function TimingScreen() {
  const params = useLocalSearchParams<{ timing: string }>();
  const kind = params.timing === 'after' ? 'after' : 'before';
  const headerOptions = useHeaderOptions();
  const { timings, choose, saveFailed, dismissSaveFailed } = useNotificationTimings();

  return (
    <>
      <Stack.Screen options={{ ...headerOptions, title: t(`settings.${kind}.title`) }} />
      <ScrollView testID="timing-screen" contentInsetAdjustmentBehavior="automatic">
        <Section footers={timingFooters(kind)}>
          <TimingChoices kind={kind} timings={timings} onChoose={choose} />
        </Section>
      </ScrollView>
      {saveFailed && <Snackbar message={t('snackbar.settingFailed')} onHide={dismissSaveFailed} />}
    </>
  );
}
