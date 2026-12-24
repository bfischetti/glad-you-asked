import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { PrimaryButton } from './PrimaryButton';
import { TextButton } from './TextButton';

/** First launch (docs/design/screens/13): start fresh, or restore a backup. */
export function Welcome({ onStart, onRestore }: { onStart: () => void; onRestore: () => void }) {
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
        <AppText variant="callout" color="textSecondary">
          {t('welcome.privacy')}
        </AppText>
      </ScrollView>
      <View
        style={{
          paddingHorizontal: theme.space.lg,
          paddingVertical: theme.space.sm,
          gap: theme.space.sm,
        }}
      >
        <PrimaryButton testID="welcome-start" label={t('welcome.start')} onPress={onStart} />
        <TextButton testID="welcome-restore" label={t('welcome.restore')} onPress={onRestore} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center' },
});
