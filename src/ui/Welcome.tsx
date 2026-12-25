import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { PrimaryButton } from './PrimaryButton';

/** What a new owner sees first, once (docs/design/screens/16). */
export function Welcome({ onStart }: { onStart: () => void }) {
  const theme = useTheme();
  return (
    <SafeAreaView
      testID="welcome-screen"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { padding: theme.size.screenPadding, gap: theme.space.md },
        ]}
      >
        <AppText variant="largeTitle" accessibilityRole="header">
          {t('app.name')}
        </AppText>
        <AppText color="textSecondary">{t('welcome.body')}</AppText>
      </ScrollView>
      <View
        style={{
          paddingHorizontal: theme.space.lg,
          paddingVertical: theme.space.sm,
        }}
      >
        <PrimaryButton testID="welcome-start" label={t('welcome.start')} onPress={onStart} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
});
