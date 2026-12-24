import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { DecorativeIcon } from './DecorativeIcon';

/** Hides what is underneath in the app switcher (docs/design/screens/14). */
export function AppCover() {
  const theme = useTheme();
  return (
    <View
      testID="app-cover"
      style={[
        StyleSheet.absoluteFill,
        styles.center,
        { backgroundColor: theme.colors.background, gap: theme.space.md },
      ]}
    >
      <DecorativeIcon name="lock-closed-outline" size={48} color={theme.colors.textSecondary} />
      <AppText variant="title">{t('app.name')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
