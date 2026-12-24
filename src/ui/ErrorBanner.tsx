import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { DecorativeIcon } from './DecorativeIcon';
import { AppText } from './AppText';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  /** "Try again" when left out. */
  retryLabel?: string;
  retryTestID?: string;
}

/** Inline error under the header: what happened, and "Try again" when there's a retry. */
export function ErrorBanner({ message, onRetry, retryLabel, retryTestID }: ErrorBannerProps) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: theme.colors.dangerSoft,
          borderRadius: theme.radius.md,
          padding: theme.space.md,
          gap: theme.space.sm,
        },
      ]}
    >
      <DecorativeIcon
        name="alert-circle-outline"
        size={theme.size.icon}
        color={theme.colors.danger}
      />
      <AppText variant="callout" style={styles.text}>
        {message}
      </AppText>
      {onRetry ? (
        <Pressable
          testID={retryTestID}
          accessibilityRole="button"
          onPress={onRetry}
          hitSlop={theme.space.md}
        >
          <AppText variant="label" color="accentText">
            {retryLabel ?? t('common.tryAgain')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
});
