import type { Ref } from 'react';
import { ScrollView, StyleSheet, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { DecorativeIcon } from './DecorativeIcon';
import { PrimaryButton } from './PrimaryButton';

/** The part a screen reader and a finger can't reach. */
const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  pointerEvents: 'none',
} as const;

interface LockScreenProps {
  /** The phone has no passcode any more, so nothing can unlock it. */
  passcodeMissing: boolean;
  onPress: () => void;
  button: Ref<HostInstance>;
}

/**
 * Hides what is underneath in the app switcher; with `lock`, it is the lock screen
 * (docs/design/screens/14). Both have the same layout, so that one becomes the other in place.
 */
export function AppCover({ lock }: { lock?: LockScreenProps }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={lock ? 'lock-screen' : 'privacy-cover'}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { gap: theme.space.md, padding: theme.size.screenPadding },
        ]}
      >
        <DecorativeIcon name="lock-closed-outline" size={48} color={theme.colors.textSecondary} />
        <AppText variant="title" accessibilityRole="header" style={styles.centred}>
          {t('app.name')}
        </AppText>
        {lock?.passcodeMissing ? (
          <AppText accessibilityLiveRegion="polite" style={styles.centred}>
            {t('lock.passcodeRemoved')}
          </AppText>
        ) : null}
      </ScrollView>
      <View
        {...(lock ? {} : HIDDEN)}
        style={{
          paddingHorizontal: theme.space.lg,
          paddingVertical: theme.space.sm,
          opacity: lock ? 1 : 0,
        }}
      >
        <PrimaryButton
          ref={lock?.button}
          testID={lock ? 'lock-unlock' : undefined}
          label={t(lock?.passcodeMissing ? 'settings.openPhoneSettings' : 'lock.unlock')}
          onPress={() => lock?.onPress()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  centred: { textAlign: 'center' },
});
